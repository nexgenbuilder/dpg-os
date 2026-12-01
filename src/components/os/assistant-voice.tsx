import { useQueryClient } from "@tanstack/react-query";
import { ActionPreview } from "@/components/os/action-preview";
import { Mic, MicOff, PhoneOff, Play, AudioLines, ShieldCheck, Hand } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { supabase } from "@/integrations/supabase/client";
import { confirmationsNeeded, isPlainYes, matchHandsFreeCommand, matchVoiceDecision } from "@/lib/assistant/voice-confirm";
import {
  extractWorkspaceRecordFromToolOutput,
  isWorkspaceKind,
  type WorkspaceRecordRef,
} from "@/lib/assistant/workspace";

type Caption = { role: "user" | "assistant"; text: string };
type Proposal = {
  id: string;
  tool: string;
  label: string;
  args: Record<string, unknown>;
  state: "waiting" | "working" | "done" | "failed";
  message?: string;
  phrases: string[];
};

function describe(args: Record<string, unknown>) {
  return Object.entries(args)
    .filter(([k, v]) => v !== "" && v !== null && v !== undefined && !/(_id|revision)$/.test(k))
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`)
    .join(" · ");
}

/** Two-way spoken conversation; the transcript is saved into this thread when the call ends. */
export function AssistantVoice({
  threadId,
  openWorkspace,
  onOpenWorkspace,
  onCloseWorkspace,
}: {
  threadId: string;
  openWorkspace?: WorkspaceRecordRef | null;
  onOpenWorkspace?: ((ref: WorkspaceRecordRef) => void) | undefined;
  onCloseWorkspace?: (() => void) | undefined;
}) {
  const queryClient = useQueryClient();
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [thinking, setThinking] = useState(false);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [handsFree, setHandsFree] = useState(false);
  const proposalsRef = useRef<Proposal[]>([]);
  const handsFreeRef = useRef(false);
  const utterance = useRef("");
  const handled = useRef(false);
  const hfPending = useRef(false);
  const [hfNotice, setHfNotice] = useState<string | null>(null);
  proposalsRef.current = proposals;
  handsFreeRef.current = handsFree;

  const decide = useCallback(
    async (id: string, approved: boolean, phrases?: string[]) => {
      const targetTool = proposalsRef.current.find((p) => p.id === id)?.tool ?? "";
      setProposals((prev) => prev.map((p) => (p.id === id ? { ...p, state: "working" } : p)));
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/assistant-action", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify(phrases ? { id, approved, via: "voice", phrases } : { id, approved, via: "tap" }),
      })
        .then((r) => r.json())
        .catch(() => ({ ok: false, message: "Could not reach the server." }));
      const r = res as { ok?: boolean; message?: string; result?: Record<string, unknown> & { message?: string } };
      const message = r.message ?? r.result?.message ?? (approved ? "Done." : "Cancelled.");
      const how = phrases ? " by voice" : "";
      setProposals((prev) =>
        prev.map((p) => (p.id === id ? { ...p, state: r.ok ? "done" : "failed", message: approved && r.ok ? `Approved${how} and saved.` : message } : p)),
      );
      if (approved && r.ok && r.result) {
        const rec = extractWorkspaceRecordFromToolOutput(targetTool, r.result);
        if (rec) onOpenWorkspace?.(rec);
      }
      void queryClient.invalidateQueries();
    },
    [queryClient, onOpenWorkspace],
  );

  /** In hands-free mode, a clear spoken "approve"/"cancel" decides the oldest waiting card. */
  const onSpoken = useCallback(
    (text: string) => {
      if (handled.current) return;
      // Spoken hands-free switch: "turn on hands-free" then a clear "yes"; "turn off hands-free" is immediate.
      const command = matchHandsFreeCommand(text);
      if (command === "off") {
        handled.current = true;
        hfPending.current = false;
        setHfNotice(handsFreeRef.current ? "Hands-free turned off by voice." : null);
        return setHandsFree(false);
      }
      if (command === "on" && !handsFreeRef.current) {
        handled.current = true;
        hfPending.current = true;
        return setHfNotice("Say “yes” to turn on hands-free approvals.");
      }
      if (hfPending.current) {
        if (isPlainYes(text)) {
          handled.current = true;
          hfPending.current = false;
          setHfNotice("Hands-free turned on by voice. Say “turn off hands-free” anytime.");
          return setHandsFree(true);
        }
        if (matchVoiceDecision(text) === "cancel") {
          handled.current = true;
          hfPending.current = false;
          return setHfNotice(null);
        }
        return;
      }
      if (!handsFreeRef.current) return;
      const target = proposalsRef.current.find((p) => p.state === "waiting");
      if (!target) return;
      const decision = matchVoiceDecision(text);
      if (!decision) return;
      handled.current = true;
      if (decision === "cancel") return void decide(target.id, false, [text]);
      const phrases = [...target.phrases, text];
      if (phrases.length >= confirmationsNeeded(target.tool)) return void decide(target.id, true, phrases);
      setProposals((prev) => prev.map((p) => (p.id === target.id ? { ...p, phrases } : p)));
    },
    [decide],
  );

  const onEvent = useCallback(
    (event: LiveEvent) => {
      const type = event.type;
      const delta = (event as { delta?: string }).delta;
      if ((type === "session.input_transcript.delta" || type === "session.output_transcript.delta") && delta) {
        const role: Caption["role"] = type === "session.input_transcript.delta" ? "user" : "assistant";
        setCaptions((prev) => {
          const last = prev[prev.length - 1];
          const next = last && last.role === role ? [...prev.slice(0, -1), { role, text: last.text + delta }] : [...prev, { role, text: delta }];
          return next.slice(-8);
        });
        if (role === "user") {
          utterance.current += delta;
          onSpoken(utterance.current);
        } else {
          utterance.current = "";
          handled.current = false;
          setThinking(false);
        }
      }
      if (type === "app.delegation.pending") setThinking(true);
      if (type === "app.action.proposed") {
        const a = (event as { action?: { id: string; tool: string; label: string; args: Record<string, unknown> } }).action;
        if (a?.id) setProposals((prev) => [...prev.filter((p) => p.id !== a.id), { ...a, state: "waiting", phrases: [] }]);
      }
      if (type === "app.workspace.open") {
        const rec = (event as { record?: { kind?: unknown; id?: unknown; label?: unknown } }).record;
        if (rec && isWorkspaceKind(rec.kind) && typeof rec.id === "string" && rec.id) {
          onOpenWorkspace?.(typeof rec.label === "string" ? { kind: rec.kind, id: rec.id, label: rec.label } : { kind: rec.kind, id: rec.id });
        }
      }
      if (type === "app.workspace.close") {
        onCloseWorkspace?.();
      }
      if (type === "app.closed") {
        setThinking(false);
        setTimeout(() => {
          void queryClient.invalidateQueries({ queryKey: ["assistant", "messages", threadId] });
          void queryClient.invalidateQueries({ queryKey: ["assistant", "threads"] });
        }, 1500);
      }
    },
    [queryClient, threadId, onSpoken, onOpenWorkspace, onCloseWorkspace],
  );

  const openWorkspaceRef = useRef<WorkspaceRecordRef | null>(openWorkspace ?? null);
  openWorkspaceRef.current = openWorkspace ?? null;

  const startPayload = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("signed out");
    return {
      token: data.session.access_token,
      conversationId: threadId,
      ...(openWorkspaceRef.current ? { openWorkspace: openWorkspaceRef.current } : {}),
    };
  }, [threadId]);

  const voice = useLiveVoice({ onEvent, startPayload });
  useEffect(() => {
    if (voice.status === "connected") {
      voice.send({ type: "app.workspace.context", record: openWorkspace ?? null });
    }
  }, [voice.status, voice.send, openWorkspace]);
  const idle = voice.status === "idle" || voice.status === "closed";
  useEffect(() => {
    if (idle) {
      setHandsFree(false);
      setHfNotice(null);
      hfPending.current = false;
    }
  }, [idle]);

  const label =
    voice.status === "connecting"
      ? "Connecting…"
      : voice.status === "connected"
        ? thinking
          ? "Checking your records…"
          : voice.muted
            ? "Muted"
            : "Listening — speak naturally"
        : voice.status === "stopping"
          ? "Ending call…"
          : null;

  return (
    <div className="border-t border-[var(--os-border)] px-3 py-2 sm:px-5">
      <audio ref={voice.audioRef} className="hidden" />
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2">
        {idle ? (
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { setCaptions([]); voice.start(); }}>
            <AudioLines className="size-4" />
            Talk with DPG Intelligence
          </Button>
        ) : (
          <>
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
            </span>
            <span className="text-sm text-foreground">{label}</span>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Switch checked={handsFree} onCheckedChange={setHandsFree} disabled={voice.status !== "connected"} aria-label="Hands-free approvals" />
              <Hand className="size-3.5" /> Hands-free
            </label>
            {hfNotice ? <span className="basis-full text-xs text-accent" role="status">{hfNotice}</span> : null}
            <div className="ml-auto flex gap-2">
              {voice.playbackBlocked ? (
                <Button size="sm" variant="outline" onClick={voice.resumePlayback} className="gap-1">
                  <Play className="size-3.5" /> Play voice
                </Button>
              ) : null}
              <Button size="sm" variant="outline" disabled={voice.status !== "connected"} onClick={() => voice.setMuted(!voice.muted)} aria-label={voice.muted ? "Unmute" : "Mute"}>
                {voice.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </Button>
              <Button size="sm" variant="destructive" className="gap-1" disabled={voice.status === "stopping"} onClick={voice.stop}>
                <PhoneOff className="size-3.5" /> End call
              </Button>
            </div>
          </>
        )}
      </div>
      {voice.error ? (
        <p className="mx-auto mt-1 max-w-3xl text-xs text-destructive">
          {/microphone|permission|notallowed/i.test(voice.error) ? "Microphone access is blocked. Allow it in your browser and try again." : voice.error}
        </p>
      ) : null}
      {proposals.length ? (
        <div className="mx-auto mt-2 max-w-3xl space-y-2">
          {proposals.map((p) => {
            const needed = confirmationsNeeded(p.tool);
            return (
              <div key={p.id} className="rounded-lg border border-accent/50 bg-accent/10 p-3">
                <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <ShieldCheck className="size-4 text-accent" /> {p.label} — needs your approval
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{describe(p.args) || "No details."}</p>
                <ActionPreview tool={p.tool} input={p.args} />
                {p.state === "waiting" || p.state === "working" ? (
                  <>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" disabled={p.state === "working"} onClick={() => decide(p.id, true)}>Approve</Button>
                      <Button size="sm" variant="outline" disabled={p.state === "working"} onClick={() => decide(p.id, false)}>Cancel</Button>
                      <span className="self-center text-xs text-muted-foreground">Works once, expires in 15 minutes.</span>
                    </div>
                    {handsFree ? (
                      <p className="mt-1.5 text-xs text-foreground">
                        {p.phrases.length
                          ? "Heard your first approval — say “confirm” once more to finish."
                          : `Say “approve” or “cancel”${needed > 1 ? " (pricing change: you’ll be asked to confirm twice)" : ""}.`}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className={`mt-2 text-xs ${p.state === "failed" ? "text-destructive" : "text-foreground"}`}>{p.message}</p>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
      {!idle && captions.length ? (
        <div className="mx-auto mt-2 max-h-32 max-w-3xl space-y-1 overflow-y-auto text-xs">
          {captions.map((caption, index) => (
            <p key={index} className={caption.role === "user" ? "text-muted-foreground" : "text-foreground"}>
              <span className="font-medium">{caption.role === "user" ? "You: " : "DPG: "}</span>
              {caption.text}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
