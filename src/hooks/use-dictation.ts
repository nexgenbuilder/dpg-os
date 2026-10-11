import { useCallback, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

function encodeWav(chunks: readonly Float32Array[], sampleRate: number): Blob {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const bytes = new ArrayBuffer(44 + length * 2);
  const view = new DataView(bytes);
  const tag = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, length * 2, true);
  let offset = 44;
  for (const chunk of chunks)
    for (const value of chunk) {
      const sample = Math.max(-1, Math.min(1, value));
      view.setInt16(offset, sample * (sample < 0 ? 32768 : 32767), true);
      offset += 2;
    }
  return new Blob([bytes], { type: "audio/wav" });
}

async function recordWav(): Promise<{ stop: () => Promise<File>; cancel: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext();
  await context.resume();
  const source = context.createMediaStreamSource(stream);
  const node = context.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  node.onaudioprocess = (event) => chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)));
  source.connect(node);
  node.connect(context.destination);
  const release = () => {
    stream.getTracks().forEach((track) => track.stop());
    node.disconnect();
    source.disconnect();
    node.onaudioprocess = null;
  };
  return {
    async stop() {
      release();
      const blob = encodeWav(chunks, context.sampleRate);
      await context.close();
      if (blob.size < 4096) throw new Error("Nothing was recorded. Hold the button a little longer.");
      return new File([blob], "recording.wav", { type: "audio/wav" });
    },
    cancel() {
      release();
      void context.close();
    },
  };
}

export type DictationState = "idle" | "recording" | "transcribing";

/** Push-to-talk: record, transcribe, and hand the text back for review before sending. */
export function useDictation(onText: (text: string) => void) {
  const [state, setState] = useState<DictationState>("idle");
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<Awaited<ReturnType<typeof recordWav>> | null>(null);

  const start = useCallback(async () => {
    if (recorder.current) return;
    setError(null);
    try {
      recorder.current = await recordWav();
      setState("recording");
    } catch {
      setError("Microphone access is blocked. Allow it in your browser to dictate.");
      setState("idle");
    }
  }, []);

  const finish = useCallback(async () => {
    const active = recorder.current;
    recorder.current = null;
    if (!active) return;
    setState("transcribing");
    try {
      const file = await active.stop();
      const { data } = await supabase.auth.getSession();
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/transcribe", {
        method: "POST",
        headers: data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {},
        body: form,
      });
      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => null)) as { error?: string; message?: string } | null;
        throw new Error(
          body?.error ||
            body?.message ||
            (response.status === 402 ? "AI credits are used up for this workspace." : "Dictation failed. Please try again."),
        );
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let text = "";
      let final: string | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() ?? "";
        for (const raw of events) {
          const data = raw
            .split(/\r?\n/)
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trim())
            .join("");
          if (!data || data === "[DONE]") continue;
          const event = JSON.parse(data) as { type?: string; delta?: string; text?: string; error?: { message?: string } };
          if (event.type === "transcript.text.delta" && event.delta) text += event.delta;
          if (event.type === "transcript.text.done" && typeof event.text === "string") final = event.text;
          if (event.error) throw new Error(event.error.message ?? "Dictation failed.");
        }
      }
      const result = (final ?? text).trim();
      if (!result) throw new Error("No speech was heard. Please try again.");
      onText(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dictation failed. Please try again.");
    } finally {
      setState("idle");
    }
  }, [onText]);

  const toggle = useCallback(() => {
    if (state === "recording") void finish();
    else if (state === "idle") void start();
  }, [state, start, finish]);

  return { state, error, toggle };
}
