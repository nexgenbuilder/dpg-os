import { useQueryClient } from "@tanstack/react-query";
import { Mic, MicOff, PhoneOff, Play, AudioLines } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { supabase } from "@/integrations/supabase/client";

type Caption = { role: "user" | "assistant"; text: string };

/** Two-way spoken conversation; the transcript is saved into this thread when the call ends. */
export function AssistantVoice({ threadId }: { threadId: string }) {
  const queryClient = useQueryClient();
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [thinking, setThinking] = useState(false);
  const lastRole = useRef<string | null>(null);

  const onEvent = useCallback(
    (event: LiveEvent) => {
      const type = event.type;
      const delta = (event as { delta?: string }).delta;
      if ((type === "session.input_transcript.delta" || type === "session.output_transcript.delta") && delta) {
        const role = type === "session.input_transcript.delta" ? "user" : "assistant";
        setCaptions((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === role && lastRole.current === role) last.text += delta;
          else next.push({ role, text: delta });
          lastRole.current = role;
          return next.slice(-8);
        });
        if (role === "assistant") setThinking(false);
      }
      if (type === "app.delegation.pending") setThinking(true);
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
