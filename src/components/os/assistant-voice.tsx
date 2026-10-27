import { useQueryClient } from "@tanstack/react-query";
import { Mic, MicOff, PhoneOff, Play, AudioLines, ShieldCheck } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { supabase } from "@/integrations/supabase/client";

type Caption = { role: "user" | "assistant"; text: string };
type Proposal = { id: string; label: string; args: Record<string, unknown>; state: "waiting" | "working" | "done" | "failed"; message?: string };

function describe(args: Record<string, unknown>) {
  return Object.entries(args)
    .filter(([k, v]) => v !== "" && v !== null && v !== undefined && !/(_id|revision)$/.test(k))
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`)
    .join(" · ");
}

/** Two-way spoken conversation; the transcript is saved into this thread when the call ends. */
export function AssistantVoice({ threadId }: { threadId: string }) {
  const queryClient = useQueryClient();
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [thinking, setThinking] = useState(false);
  const [proposals, setProposals] = useState<Proposal[]>([]);

  const decide = useCallback(async (id: string, approved: boolean) => {
    setProposals((prev) => prev.map((p) => (p.id === id ? { ...p, state: "working" } : p)));
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/assistant-action", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ id, approved }),
    }).then((r) => r.json()).catch(() => ({ ok: false, message: "Could not reach the server." }));
    const r = res as { ok?: boolean; message?: string; result?: { message?: string } };
    const message = r.message ?? r.result?.message ?? (approved ? "Done." : "Cancelled.");
    setProposals((prev) => prev.map((p) => (p.id === id ? { ...p, state: r.ok ? "done" : "failed", message: approved && r.ok ? "Approved and saved." : message } : p)));
    void queryClient.invalidateQueries();
  }, [queryClient]);

  const onEvent = useCallback(
    (event: LiveEvent) => {
      const type = event.type;
      const delta = (event as { delta?: string }).delta;
      if ((type === "session.input_transcript.delta" || type === "session.output_transcript.delta") && delta) {
        const role: Caption["role"] = type === "session.input_transcript.delta" ? "user" : "assistant";
        setCaptions((prev) => {
          const last = prev[prev.length - 1];
          const next =
            last && last.role === role
              ? [...prev.slice(0, -1), { role, text: last.text + delta }]
              : [...prev, { role, text: delta }];
          return next.slice(-8);
        });
        if (role === "assistant") setThinking(false);
      }
      if (type === "app.delegation.pending") setThinking(true);
      if (type === "app.action.proposed") {
        const a = (event as { action?: { id: string; label: string; args: Record<string, unknown> } }).action;
        if (a?.id) setProposals((prev) => [...prev.filter((p) => p.id !== a.id), { ...a, state: "waiting" }]);
      }
      if (type === "app.closed") {
        setThinking(false);
        // The server saves the transcript as the call closes; refresh shortly after.
        setTimeout(() => {
          void queryClient.invalidateQueries({ queryKey: ["assistant", "messages", threadId] });
          void queryClient.invalidateQueries({ queryKey: ["assistant", "threads"] });
        }, 1500);
      }
    },
    [queryClient, threadId],
  );

  const startPayload = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("signed out");
    return { token: data.session.access_token, conversationId: threadId };
  }, [threadId]);

  const voice = useLiveVoice({ onEvent, startPayload });
  const idle = voice.status === "idle" || voice.status === "closed";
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
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={() => {
              setCaptions([]);
              voice.start();
            }}
          >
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
            <div className="ml-auto flex gap-2">
              {voice.playbackBlocked ? (
                <Button size="sm" variant="outline" onClick={voice.resumePlayback} className="gap-1">
                  <Play className="size-3.5" /> Play voice
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                disabled={voice.status !== "connected"}
                onClick={() => voice.setMuted(!voice.muted)}
                aria-label={voice.muted ? "Unmute" : "Mute"}
              >
                {voice.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="gap-1"
                disabled={voice.status === "stopping"}
                onClick={voice.stop}
              >
                <PhoneOff className="size-3.5" /> End call
              </Button>
            </div>
          </>
        )}
      </div>
      {voice.error ? (
        <p className="mx-auto mt-1 max-w-3xl text-xs text-destructive">
          {/microphone|permission|notallowed/i.test(voice.error)
            ? "Microphone access is blocked. Allow it in your browser and try again."
            : voice.error}
        </p>
      ) : null}
      {proposals.length ? (
        <div className="mx-auto mt-2 max-w-3xl space-y-2">
          {proposals.map((p) => (
            <div key={p.id} className="rounded-lg border border-accent/50 bg-accent/10 p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <ShieldCheck className="size-4 text-accent" /> {p.label} — needs your approval
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{describe(p.args) || "No details."}</p>
              {p.state === "waiting" || p.state === "working" ? (
                <div className="mt-2 flex gap-2">
                  <Button size="sm" disabled={p.state === "working"} onClick={() => decide(p.id, true)}>Approve</Button>
                  <Button size="sm" variant="outline" disabled={p.state === "working"} onClick={() => decide(p.id, false)}>Cancel</Button>
                  <span className="self-center text-xs text-muted-foreground">Works once, expires in 15 minutes.</span>
                </div>
              ) : (
                <p className={`mt-2 text-xs ${p.state === "failed" ? "text-destructive" : "text-foreground"}`}>{p.message}</p>
              )}
            </div>
          ))}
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
