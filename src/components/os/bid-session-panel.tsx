import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { DraftingCompass, History, Pause, Play, X } from "lucide-react";
import { AssistantChat } from "./assistant-chat";
import { OsButton } from "./os-form";
import { OsPill } from "./os-ui";
import { StartBidButton } from "./start-bid-button";
import { bidSessionsQueryOptions } from "@/lib/estimating/bid-sessions";
import { assistantMessagesQueryOptions } from "@/lib/assistant/conversations";
import { useOsSession } from "@/lib/os-session";
import { useCanWrite } from "@/lib/os-permissions";
import { supabase } from "@/integrations/supabase/client";

export function BidSessionPanel({ versionId, versionNumber, name, locked, initiallyOpen, onDockChange, mobileView = "estimate", onMobileView }: {
  versionId: string; versionNumber: number; name: string; locked: boolean; initiallyOpen: boolean;
  /** Called when the conversation opens/closes so the page can make room beside it on wide screens. */
  onDockChange?: (docked: boolean) => void;
  /** Phones/tablets: which half of the workspace is showing. */
  mobileView?: "estimate" | "chat";
  onMobileView?: (view: "estimate" | "chat") => void;
}) {
  const sessions = useQuery(bidSessionsQueryOptions(versionId));
  const { data: user } = useOsSession();
  const { data: canWrite = false } = useCanWrite("estimating");
  const own = sessions.data?.find((s) => s.created_by === user?.userId);
  const [open, setOpen] = useState(initiallyOpen);
  const client = useQueryClient();
  const docked = Boolean(own && open);
  useEffect(() => { onDockChange?.(docked); }, [docked, onDockChange]);
  useEffect(() => { if (mobileView === "chat") setOpen(true); }, [mobileView]);
  const status = useMutation({
    mutationFn: async (value: "OPEN" | "PAUSED" | "CLOSED") => {
      if (!own || !canWrite) throw new Error("This session cannot be changed by your account.");
      const { error } = await supabase.from("bid_sessions").update({ status: value }).eq("id", own.id).select("id").single();
      if (error) throw new Error(error.message);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["bid-sessions", versionId] }),
  });
  return (
    <section aria-label="Saved bid session" className="mb-5 border-y border-[var(--os-border)] py-4">
      {own && onMobileView ? (
        <div role="tablist" aria-label="Bid workspace view" className="sticky top-14 z-20 -mt-1 mb-3 grid grid-cols-2 rounded-lg border border-[var(--os-border)] bg-background p-1 xl:hidden">
          {(["estimate", "chat"] as const).map((v) => (
            <button key={v} role="tab" aria-selected={mobileView === v} onClick={() => onMobileView(v)}
              className={`rounded-md py-2 text-sm font-medium ${mobileView === v ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>
              {v === "estimate" ? "Estimate" : "Conversation"}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <DraftingCompass className="size-5 shrink-0 text-accent" />
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground">AI bid session <span className="text-sm font-normal text-muted-foreground">· v{versionNumber}</span></h2>
            <p className="text-xs text-muted-foreground">{own ? "Your saved conversation" : "No conversation started by you for this version"}</p>
          </div>
          {own ? <OsPill label={own.status === "OPEN" ? "Open" : own.status === "PAUSED" ? "Paused" : "Closed"} tone={own.status === "OPEN" ? "good" : "muted"} /> : null}
        </div>
        {own ? (
          <div className="flex flex-wrap gap-2">
            <OsButton variant="ghost" onClick={() => setOpen(!open)}><History className="size-4" />{open ? "Hide conversation" : "Open conversation"}</OsButton>
            {canWrite && own.status !== "OPEN" ? <OsButton disabled={status.isPending} onClick={() => { status.mutate("OPEN"); setOpen(true); }}><Play className="size-4" />Resume session</OsButton> : null}
            {canWrite && own.status === "OPEN" ? <>
              <OsButton variant="ghost" aria-label="Pause bid session" title="Pause bid session" disabled={status.isPending} onClick={() => status.mutate("PAUSED")}><Pause className="size-4" /></OsButton>
              <OsButton variant="ghost" aria-label="Close bid session" title="Close bid session" disabled={status.isPending} onClick={() => status.mutate("CLOSED")}><X className="size-4" /></OsButton>
            </> : null}
          </div>
        ) : !locked && !sessions.isPending ? <StartBidButton input={{ versionId }} /> : null}
      </div>
      {sessions.isPending ? <p className="mt-3 text-sm text-muted-foreground">Loading saved sessions…</p> : null}
      {sessions.error || status.error ? <p role="alert" className="mt-3 text-sm text-destructive">{(sessions.error ?? status.error)?.message}</p> : null}
      {!own && locked ? <p className="mt-3 text-xs text-muted-foreground">Create a draft revision to start a new AI bid session. Existing conversations remain saved.</p> : null}
      {sessions.data?.filter((s) => s.created_by !== user?.userId).map((s) => (
        <p key={s.id} className="mt-2 text-xs text-muted-foreground">{s.creator?.full_name ?? "Team member"} · {s.status.toLowerCase()} session · private conversation</p>
      ))}
      {own && open ? <aside aria-label="Bid conversation" className={`mt-4 ${onMobileView && mobileView === "estimate" ? "hidden" : ""} xl:fixed xl:bottom-4 xl:right-4 xl:top-20 xl:z-30 xl:mt-0 xl:flex xl:w-[420px] xl:flex-col xl:rounded-xl xl:border xl:border-[var(--os-border)] xl:bg-background xl:p-3 xl:shadow-lg`}>
        <div className="mb-2 hidden items-center justify-between xl:flex"><p className="text-sm font-semibold text-foreground">Bid conversation · v{versionNumber}</p><OsButton variant="ghost" aria-label="Hide conversation" onClick={() => setOpen(false)}><X className="size-4" /></OsButton></div>
        <SavedBidConversation threadId={own.assistant_conversation_id} label={`${name} · v${versionNumber}`} writable={canWrite && own.status === "OPEN"} /></aside> : null}
    </section>
  );
}

function SavedBidConversation({ threadId, label, writable }: { threadId: string; label: string; writable: boolean }) {
  const messages = useQuery(assistantMessagesQueryOptions(threadId));
  if (messages.isPending) return <p className="mt-4 text-sm text-muted-foreground">Loading conversation…</p>;
  if (messages.error) return <p role="alert" className="mt-4 text-sm text-destructive">{messages.error.message}</p>;
  if (!writable) return <div className="mt-4 max-h-96 space-y-4 overflow-y-auto border-t border-[var(--os-border)] pt-4">
    {(messages.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No messages saved yet.</p> : null}
    {(messages.data ?? []).map((m) => <div key={m.id}><p className="text-xs font-semibold text-muted-foreground">{m.role === "user" ? "You" : "DPG Intelligence"}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{m.parts.filter((p) => p.type === "text").map((p) => p.text).join("\n")}</p></div>)}
  </div>;
  return <div className="mt-4 flex h-[640px] max-h-[80dvh] min-h-[400px] min-w-0 flex-col xl:mt-0 xl:h-auto xl:max-h-none xl:min-h-0 xl:flex-1"><AssistantChat key={threadId} threadId={threadId} initialMessages={messages.data ?? []} contextLabel={label} /></div>;
}