import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import {
  ArrowLeft,
  CornerDownRight,
  Flag,
  Loader2,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Search,
  Send,
  SmilePlus,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useDictation } from "@/hooks/use-dictation";
import { Mic, Square } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { useOsSession } from "@/lib/os-session";
import { OsCard, OsEmpty, OsPageHeader, OsPill, shortDate } from "@/components/os/os-ui";
import { OsButton } from "@/components/os/os-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DECISION_LABEL, canEditMessage, findMentions, groupReactions, taskDraftFromMessage, threadTitle, type Person } from "@/lib/team/team";
import { ListTodo } from "lucide-react";

function TaskForm({ msg, thread, people, me, onDone }: {
  msg: { body: string };
  thread: { related_type: string | null; related_id: string | null; related_label: string | null };
  people: Person[]; me: string; onDone: () => void;
}) {
  const draft = taskDraftFromMessage(msg.body, thread);
  const [title, setTitle] = useState(draft.title);
  const [owner, setOwner] = useState(me);
  const [due, setDue] = useState("");
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("tasks").insert({
        title: title.trim() || draft.title,
        description: draft.description,
        assigned_to: owner || null,
        due_at: due ? new Date(`${due}T17:00:00`).toISOString() : null,
        task_type: "FOLLOW_UP",
        related_type: draft.related_type,
        related_id: draft.related_id,
        related_label: draft.related_label,
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries(); onDone(); },
  });
  const field = "w-full rounded-lg border border-[var(--os-border)] bg-transparent px-3 py-2 text-sm text-foreground";
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <label className="block text-xs text-muted-foreground">Task<input className={field} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="block text-xs text-muted-foreground">Owner
        <select className={field} value={owner} onChange={(e) => setOwner(e.target.value)}>
          {people.map((p) => <option key={p.id} value={p.id}>{p.id === me ? "Me" : p.full_name}</option>)}
        </select>
      </label>
      <label className="block text-xs text-muted-foreground">Due<input type="date" className={field} value={due} onChange={(e) => setDue(e.target.value)} /></label>
      {draft.related_label ? <p className="text-xs text-muted-foreground">Linked to {draft.related_label}</p> : null}
      {save.error ? <p role="alert" className="text-xs text-destructive">{save.error.message}</p> : null}
      <OsButton type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Create task"}</OsButton>
    </form>
  );
}

export const Route = createFileRoute("/_authenticated/os/messages")({
  staticData: { sitemap: false },
  validateSearch: z.object({ thread: z.string().uuid().optional() }),
  head: () => ({
    meta: [
      { title: "Messages — DPG OS" },
      { name: "description", content: "Internal team messages, groups and project threads for DPG." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MessagesPage,
});

type Attachment = { path: string; name: string; type: string; size: number };
type DecisionRef = { type: string; id: string; label: string };
type Msg = {
  id: string; thread_id: string; parent_id: string | null; author_id: string; body: string; mentions: string[];
  attachments: Attachment[]; is_decision: boolean; decision_ref: DecisionRef | null; decided_by: string | null;
  pinned: boolean; edited_at: string | null; deleted_at: string | null; created_at: string;
};
type ThreadRow = {
  id: string | null; kind: string | null; title: string | null; related_type: string | null; related_id: string | null;
  related_label: string | null; last_message_at: string | null; dm_key: string | null; notify: string | null;
  last_read_at: string | null; unread: number | null;
};

const EMOJI = ["👍", "✅", "👀", "❤️", "🎉"];
const time = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function usePeople() {
  return useQuery({
    queryKey: ["team-people"],
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, full_name, title, is_active").order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });
}

function MessagesPage() {
  const { thread } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const me = session?.userId ?? "";
  const { data: people = [] } = usePeople();
  const names = useMemo(() => new Map(people.map((p) => [p.id, p.full_name])), [people]);
  const [newOpen, setNewOpen] = useState(false);
  const [search, setSearch] = useState("");

  const threads = useQuery({
    queryKey: ["team-threads", me],
    enabled: Boolean(me),
    queryFn: async () => {
      const { data, error } = await supabase.from("my_team_threads").select("*").order("last_message_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ThreadRow[];
    },
  });

  // Live list updates: RLS only delivers messages from conversations I can see.
  useEffect(() => {
    if (!me) return;
    const ch = supabase
      .channel(`team-list-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "team_messages" }, () => {
        qc.invalidateQueries({ queryKey: ["team-threads", me] });
        qc.invalidateQueries({ queryKey: ["team-unread", me] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [me, qc]);

  const markAllRead = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("team_thread_members").update({ last_read_at: new Date().toISOString() }).eq("user_id", me);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["team-threads", me] });
      qc.invalidateQueries({ queryKey: ["team-unread", me] });
    },
  });

  const open = (id: string) => navigate({ to: "/os/messages", search: { thread: id } });
  const list = threads.data ?? [];
  const totalUnread = list.reduce((n, t) => n + (t.notify === "muted" ? 0 : (t.unread ?? 0)), 0);

  return (
    <>
      <div className={thread ? "hidden lg:block" : ""}>
        <OsPageHeader
          eyebrow="Team"
          title="Messages"
          subtitle="Direct messages, groups and project threads. Internal only, never shown to customers."
          actions={
            <div className="flex flex-wrap gap-2">
              {totalUnread > 0 ? (
                <OsButton variant="ghost" onClick={() => markAllRead.mutate()}>Mark all read</OsButton>
              ) : null}
              <OsButton onClick={() => setNewOpen(true)}><Plus className="size-4" /> New conversation</OsButton>
            </div>
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className={thread ? "hidden lg:block" : ""}>
          <OsCard className="p-0">
            <div className="border-b border-[var(--os-border)] p-3">
              <label className="flex items-center gap-2 rounded-lg border border-[var(--os-border)] px-3">
                <Search className="size-4 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search messages"
                  aria-label="Search messages"
                  className="h-10 w-full bg-transparent text-sm outline-none"
                />
                {search ? <button aria-label="Clear search" onClick={() => setSearch("")}><X className="size-4" /></button> : null}
              </label>
            </div>
            {search.trim().length >= 2 ? (
              <SearchResults query={search} names={names} people={people} onOpen={open} />
            ) : threads.isLoading ? (
              <OsEmpty message="Loading conversations…" />
            ) : list.length === 0 ? (
              <OsEmpty message="No conversations yet. Start one, or open Team chat on a project." />
            ) : (
              <ul className="max-h-[70vh] divide-y divide-[var(--os-border)] overflow-y-auto">
                {list.map((t) => (
                  <li key={t.id}>
                    <button
                      onClick={() => t.id && open(t.id)}
                      data-active={t.id === thread}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--os-border)]/30 data-[active=true]:bg-accent/10"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--os-border)] text-xs font-semibold text-muted-foreground">
                        {t.kind === "DM" ? "DM" : t.kind === "GROUP" ? <Users className="size-4" /> : "#"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm ${t.unread ? "font-semibold text-foreground" : "text-foreground"}`}>
                          {threadTitle({ kind: t.kind ?? "", title: t.title, related_label: t.related_label, dm_key: t.dm_key }, me, names)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t.kind === "RECORD" ? `Project thread · ${t.related_type}` : t.kind === "GROUP" ? "Group" : "Direct"}
                          {t.notify === "muted" ? " · Muted" : t.notify === "mentions" ? " · Mentions only" : ""}
                          {t.last_message_at ? ` · ${shortDate(t.last_message_at)}` : ""}
                        </span>
                      </span>
                      {t.unread && t.notify !== "muted" ? (
                        <span className="min-w-5 rounded-full bg-accent px-1.5 text-center text-xs font-bold leading-5 text-accent-foreground">{t.unread}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </OsCard>
        </div>

        <div className={thread ? "" : "hidden lg:block"}>
          {thread ? (
            <ThreadView key={thread} threadId={thread} me={me} people={people} names={names} />
          ) : (
            <OsCard><OsEmpty message="Pick a conversation to read it." /></OsCard>
          )}
        </div>
      </div>

      <NewConversationDialog open={newOpen} onOpenChange={setNewOpen} me={me} people={people} onCreated={open} />
    </>
  );
}

function SearchResults({ query, names, people, onOpen }: { query: string; names: Map<string, string>; people: Person[]; onOpen: (id: string) => void }) {
  const [person, setPerson] = useState("");
  const [days, setDays] = useState("0");
  const [files, setFiles] = useState(false);
  const [decisions, setDecisions] = useState(false);
  const q = query.trim().replace(/[%,()]/g, " ");
  const res = useQuery({
    queryKey: ["team-search", q, person, days, files, decisions],
    queryFn: async () => {
      let r = supabase.from("team_messages").select("id, thread_id, body, author_id, created_at, is_decision, attachments").is("deleted_at", null).ilike("body", `%${q}%`).order("created_at", { ascending: false }).limit(40);
      if (person) r = r.eq("author_id", person);
      if (days !== "0") r = r.gte("created_at", new Date(Date.now() - Number(days) * 86_400_000).toISOString());
      if (files) r = r.neq("attachments", "[]");
      if (decisions) r = r.eq("is_decision", true);
      const { data, error } = await r;
      if (error) throw error;
      const ids = [...new Set((data ?? []).map((m) => m.thread_id))];
      const { data: th } = ids.length ? await supabase.from("team_threads").select("id, title, related_label, kind").in("id", ids) : { data: [] };
      const label = new Map((th ?? []).map((t) => [t.id, t.related_label ?? t.title ?? (t.kind === "DM" ? "Direct message" : "Group")]));
      return (data ?? []).map((m) => ({ ...m, where: label.get(m.thread_id) ?? "" }));
    },
  });
  const sel = "h-9 rounded-lg border border-[var(--os-border)] bg-transparent px-2 text-xs";
  return (
    <div>
      <div className="flex flex-wrap gap-2 border-b border-[var(--os-border)] p-3">
        <select aria-label="From person" className={sel} value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">Anyone</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select>
        <select aria-label="Date range" className={sel} value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="0">Any time</option><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option>
        </select>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={files} onChange={(e) => setFiles(e.target.checked)} /> Has file</label>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={decisions} onChange={(e) => setDecisions(e.target.checked)} /> Decisions</label>
      </div>
      {res.isLoading ? <OsEmpty message="Searching…" /> : (res.data ?? []).length === 0 ? <OsEmpty message="No matching messages." /> : (
        <ul className="max-h-[60vh] divide-y divide-[var(--os-border)] overflow-y-auto">
          {(res.data ?? []).map((m) => (
            <li key={m.id}>
              <button onClick={() => onOpen(m.thread_id)} className="w-full px-4 py-3 text-left hover:bg-[var(--os-border)]/30">
                <span className="block text-xs text-muted-foreground">{m.where} · {names.get(m.author_id) ?? "Teammate"} · {shortDate(m.created_at)}{m.is_decision ? " · Decision" : ""}</span>
                <span className="line-clamp-2 text-sm text-foreground">{m.body}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ThreadView({ threadId, me, people, names }: { threadId: string; me: string; people: Person[]; names: Map<string, string> }) {
  const qc = useQueryClient();
  const bottom = useRef<HTMLDivElement>(null);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [decisionFor, setDecisionFor] = useState<Msg | null>(null);
  const [taskFor, setTaskFor] = useState<Msg | null>(null);
  const [openReplies, setOpenReplies] = useState<Set<string>>(new Set());

  const data = useQuery({
    queryKey: ["team-thread", threadId],
    queryFn: async () => {
      const [{ data: t, error: te }, { data: members }, { data: msgs, error: me2 }] = await Promise.all([
        supabase.from("team_threads").select("*").eq("id", threadId).maybeSingle(),
        supabase.from("team_thread_members").select("user_id, last_read_at, notify").eq("thread_id", threadId),
        supabase.from("team_messages").select("*").eq("thread_id", threadId).order("created_at").limit(500),
      ]);
      if (te) throw te;
      if (me2) throw me2;
      const ids = (msgs ?? []).map((m) => m.id);
      const { data: reactions } = ids.length ? await supabase.from("team_message_reactions").select("message_id, user_id, emoji").in("message_id", ids) : { data: [] };
      return { thread: t, members: members ?? [], messages: (msgs ?? []) as unknown as Msg[], reactions: reactions ?? [] };
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel(`team-thread-${threadId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "team_messages", filter: `thread_id=eq.${threadId}` }, () => {
        qc.invalidateQueries({ queryKey: ["team-thread", threadId] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [threadId, qc]);

  const isMember = (data.data?.members ?? []).some((m) => m.user_id === me);
  const count = data.data?.messages.length ?? 0;
  // Mark read whenever new messages arrive while I'm looking.
  useEffect(() => {
    if (!isMember || !me) return;
    void supabase.from("team_thread_members").update({ last_read_at: new Date().toISOString() }).eq("thread_id", threadId).eq("user_id", me).then(() => {
      qc.invalidateQueries({ queryKey: ["team-threads", me] });
      qc.invalidateQueries({ queryKey: ["team-unread", me] });
    });
    bottom.current?.scrollIntoView({ block: "end" });
  }, [count, isMember, me, threadId, qc]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["team-thread", threadId] });
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Database["public"]["Tables"]["team_messages"]["Update"] }) => {
      const { error } = await supabase.from("team_messages").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const react = useMutation({
    mutationFn: async ({ id, emoji, mine }: { id: string; emoji: string; mine: boolean }) => {
      const { error } = mine
        ? await supabase.from("team_message_reactions").delete().eq("message_id", id).eq("user_id", me).eq("emoji", emoji)
        : await supabase.from("team_message_reactions").insert({ message_id: id, emoji });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const setNotify = useMutation({
    mutationFn: async (notify: string) => {
      const { error } = await supabase.from("team_thread_members").update({ notify }).eq("thread_id", threadId).eq("user_id", me);
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      qc.invalidateQueries({ queryKey: ["team-threads", me] });
    },
  });

  if (data.isLoading) return <OsCard><OsEmpty message="Loading conversation…" /></OsCard>;
  if (data.error || !data.data?.thread) return <OsCard><OsEmpty message="This conversation isn't available to you." /></OsCard>;
  const { thread, members, messages, reactions } = data.data;
  const title = threadTitle(thread, me, names);
  const top = messages.filter((m) => !m.parent_id);
  const repliesOf = (id: string) => messages.filter((m) => m.parent_id === id);
  const pinned = messages.filter((m) => m.pinned && !m.deleted_at);
  const myNotify = members.find((m) => m.user_id === me)?.notify ?? "all";
  const lastMine = [...messages].reverse().find((m) => m.author_id === me && !m.deleted_at);
  const seenBy = lastMine
    ? members.filter((m) => m.user_id !== me && Date.parse(m.last_read_at) >= Date.parse(lastMine.created_at)).map((m) => names.get(m.user_id) ?? "Teammate")
    : [];
  const recordHref = thread.related_type === "project" ? `/os/projects/${thread.related_id}` : thread.related_type === "opportunity" ? `/os/opportunities/${thread.related_id}` : thread.related_type === "estimate" ? `/os/estimating/${thread.related_id}` : null;

  const renderMsg = (m: Msg, nested = false) => {
    const rs = groupReactions(reactions.filter((r) => r.message_id === m.id), me);
    const replies = nested ? [] : repliesOf(m.id);
    return (
      <li key={m.id} id={`msg-${m.id}`} className={`group ${nested ? "ml-6 border-l border-[var(--os-border)] pl-3" : ""}`}>
        <div className={`rounded-lg px-3 py-2 ${m.is_decision ? "border border-accent/50 bg-accent/5" : ""}`}>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-semibold text-foreground">{names.get(m.author_id) ?? "Teammate"}</span>
            <span className="text-xs text-muted-foreground">{time(m.created_at)}{m.edited_at && !m.deleted_at ? " · edited" : ""}</span>
            {m.pinned ? <Pin className="size-3 text-accent" aria-label="Pinned" /> : null}
          </div>
          {m.deleted_at ? (
            <p className="text-sm italic text-muted-foreground">Message removed</p>
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm text-foreground">{m.body}</p>
          )}
          {m.attachments?.length ? <Attachments items={m.attachments} /> : null}
          {m.is_decision ? (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-accent">
              <Flag className="size-3" /> {DECISION_LABEL}
              {m.decided_by ? ` · marked by ${names.get(m.decided_by) ?? "teammate"}` : ""}
              {m.decision_ref ? <span className="text-muted-foreground">· Linked to {m.decision_ref.label}</span> : null}
            </p>
          ) : null}
          {rs.length ? (
            <div className="mt-1 flex flex-wrap gap-1">
              {rs.map((r) => (
                <button key={r.emoji} onClick={() => react.mutate({ id: m.id, emoji: r.emoji, mine: r.mine })} className={`rounded-full border px-2 text-xs ${r.mine ? "border-accent text-accent" : "border-[var(--os-border)] text-muted-foreground"}`}>
                  {r.emoji} {r.count}
                </button>
              ))}
            </div>
          ) : null}
          {!m.deleted_at ? (
            <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100">
              {!nested ? <IconBtn label="Reply" onClick={() => setReplyTo(m)}><CornerDownRight className="size-3.5" /></IconBtn> : null}
              <details className="relative">
                <summary className="flex cursor-pointer list-none items-center rounded px-1.5 py-1 hover:text-foreground" aria-label="React"><SmilePlus className="size-3.5" /></summary>
                <div className="absolute z-10 mt-1 flex gap-1 rounded-lg border border-[var(--os-border)] bg-[var(--os-panel)] p-1">
                  {EMOJI.map((e) => <button key={e} className="px-1 text-base" onClick={(ev) => { ev.currentTarget.closest("details")?.removeAttribute("open"); react.mutate({ id: m.id, emoji: e, mine: rs.some((r) => r.emoji === e && r.mine) }); }}>{e}</button>)}
                </div>
              </details>
              <IconBtn label={m.pinned ? "Unpin" : "Pin"} onClick={() => update.mutate({ id: m.id, patch: { pinned: !m.pinned } })}><Pin className="size-3.5" /></IconBtn>
              <IconBtn label={m.is_decision ? "Unmark decision" : "Mark as decision"} onClick={() => (m.is_decision ? update.mutate({ id: m.id, patch: { is_decision: false, decision_ref: null } }) : setDecisionFor(m))}><Flag className="size-3.5" /></IconBtn>
              <IconBtn label="Make a task" onClick={() => setTaskFor(m)}><ListTodo className="size-3.5" /></IconBtn>
              {canEditMessage(m, me) ? (
                <>
                  <IconBtn label="Edit" onClick={() => setEditing(m)}><Pencil className="size-3.5" /></IconBtn>
                  <IconBtn label="Remove" onClick={() => window.confirm("Remove this message? It will show as removed.") && update.mutate({ id: m.id, patch: { deleted_at: new Date().toISOString() } })}><Trash2 className="size-3.5" /></IconBtn>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
        {replies.length ? (
          <div className="mt-1">
            <button
              className="ml-3 text-xs font-semibold text-accent"
              onClick={() => setOpenReplies((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}
            >
              {openReplies.has(m.id) ? "Hide replies" : `${replies.length} ${replies.length === 1 ? "reply" : "replies"}`}
            </button>
            {openReplies.has(m.id) ? <ul className="mt-1 space-y-1">{replies.map((r) => renderMsg(r, true))}</ul> : null}
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <OsCard className="flex flex-col p-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--os-border)] px-3 py-3">
        <Link to="/os/messages" search={{}} className="rounded p-1 text-muted-foreground hover:text-foreground lg:hidden" aria-label="Back to conversations"><ArrowLeft className="size-5" /></Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-foreground">{title}</h2>
          <p className="truncate text-xs text-muted-foreground">
            {thread.kind === "RECORD" ? "Project thread · visible to the team" : `${members.length} ${members.length === 1 ? "person" : "people"}: ${members.map((m) => names.get(m.user_id) ?? "Teammate").join(", ")}`}
          </p>
        </div>
        {recordHref ? <a href={recordHref} className="text-xs font-semibold text-accent">Open record</a> : null}
        {isMember ? (
          <select aria-label="Notifications" value={myNotify} onChange={(e) => setNotify.mutate(e.target.value)} className="h-9 rounded-lg border border-[var(--os-border)] bg-transparent px-2 text-xs">
            <option value="all">All messages</option>
            <option value="mentions">Mentions only</option>
            <option value="muted">Muted</option>
          </select>
        ) : null}
      </div>

      {pinned.length ? (
        <div className="border-b border-[var(--os-border)] px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Pinned</p>
          <ul className="mt-1 space-y-1">
            {pinned.map((m) => (
              <li key={m.id}><a href={`#msg-${m.id}`} className="line-clamp-1 text-xs text-foreground hover:text-accent">{m.is_decision ? "Decision: " : ""}{m.body}</a></li>
            ))}
          </ul>
        </div>
      ) : null}

      <ul className="max-h-[60vh] min-h-[40vh] space-y-1 overflow-y-auto px-1 py-3">
        {top.length === 0 ? <OsEmpty message="No messages yet. Say hello." /> : top.map((m) => renderMsg(m))}
        <div ref={bottom} />
      </ul>
      {seenBy.length ? <p className="px-4 pb-1 text-right text-[11px] text-muted-foreground">Seen by {seenBy.join(", ")}</p> : null}

      <Composer threadId={threadId} people={people} replyTo={replyTo} onClearReply={() => setReplyTo(null)} onSent={refresh} names={names} />

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit message</DialogTitle></DialogHeader>
          {editing ? <EditForm msg={editing} onSave={(body) => { update.mutate({ id: editing.id, patch: { body } }); setEditing(null); }} /> : null}
        </DialogContent>
      </Dialog>

      <DecisionDialog
        msg={decisionFor}
        thread={thread}
        onClose={() => setDecisionFor(null)}
        onSave={(ref) => {
          if (decisionFor) update.mutate({ id: decisionFor.id, patch: { is_decision: true, decision_ref: ref } as Database["public"]["Tables"]["team_messages"]["Update"] });
          setDecisionFor(null);
        }}
      />
      <Dialog open={Boolean(taskFor)} onOpenChange={(o) => !o && setTaskFor(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Make a follow-up task</DialogTitle></DialogHeader>
          {taskFor ? <TaskForm msg={taskFor} thread={thread} people={people} me={me} onDone={() => setTaskFor(null)} /> : null}
        </DialogContent>
      </Dialog>
      {update.error ? <p role="alert" className="px-4 pb-2 text-xs text-destructive">{update.error.message}</p> : null}
    </OsCard>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="rounded px-1.5 py-1 hover:text-foreground">
      {children}
    </button>
  );
}

function Attachments({ items }: { items: Attachment[] }) {
  const urls = useQuery({
    queryKey: ["team-files", items.map((i) => i.path).join("|")],
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.storage.from("team-files").createSignedUrls(items.map((i) => i.path), 3600);
      return new Map((data ?? []).map((d) => [d.path ?? "", d.signedUrl]));
    },
  });
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {items.map((a) => {
        const url = urls.data?.get(a.path);
        return a.type.startsWith("image/") && url ? (
          <a key={a.path} href={url} target="_blank" rel="noreferrer"><img src={url} alt={a.name} className="h-28 w-28 rounded-lg border border-[var(--os-border)] object-cover" /></a>
        ) : (
          <a key={a.path} href={url ?? undefined} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-[var(--os-border)] px-2 py-1 text-xs text-foreground"><Paperclip className="size-3" />{a.name}</a>
        );
      })}
    </div>
  );
}

function Composer({ threadId, people, replyTo, onClearReply, onSent, names }: { threadId: string; people: Person[]; replyTo: Msg | null; onClearReply: () => void; onSent: () => void; names: Map<string, string> }) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const dictation = useDictation((text) => setBody((b) => (b.trim() ? `${b.trim()} ${text}` : text)));
  const mentionQuery = /(?:^|\s)@([a-z]*)$/i.exec(body)?.[1];
  const suggestions = mentionQuery !== undefined ? people.filter((p) => p.full_name.toLowerCase().startsWith(mentionQuery.toLowerCase())).slice(0, 5) : [];

  const send = useMutation({
    mutationFn: async () => {
      const text = body.trim();
      if (!text && files.length === 0) return;
      const attachments: Attachment[] = [];
      for (const f of files) {
        const path = `${threadId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
        const { error } = await supabase.storage.from("team-files").upload(path, f, { contentType: f.type });
        if (error) throw new Error(`${f.name}: ${error.message}`);
        attachments.push({ path, name: f.name, type: f.type || "application/octet-stream", size: f.size });
      }
      const { error } = await supabase.from("team_messages").insert({
        thread_id: threadId,
        parent_id: replyTo?.id ?? null,
        body: text,
        mentions: findMentions(text, people),
        attachments,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setBody("");
      setFiles([]);
      onClearReply();
      onSent();
    },
  });

  return (
    <div className="sticky bottom-16 border-t border-[var(--os-border)] bg-[var(--os-panel)] p-3 lg:bottom-0">
      {replyTo ? (
        <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
          <CornerDownRight className="size-3" /> Replying to {names.get(replyTo.author_id) ?? "teammate"}: <span className="line-clamp-1 flex-1">{replyTo.body}</span>
          <button aria-label="Cancel reply" onClick={onClearReply}><X className="size-3.5" /></button>
        </div>
      ) : null}
      {files.length ? (
        <div className="mb-2 flex flex-wrap gap-1">
          {files.map((f, i) => (
            <OsPill key={`${f.name}-${i}`} label={f.name} />
          ))}
          <button className="text-xs text-muted-foreground" onClick={() => setFiles([])}>Clear files</button>
        </div>
      ) : null}
      {suggestions.length ? (
        <div className="mb-2 flex flex-wrap gap-1">
          {suggestions.map((p) => (
            <button
              key={p.id}
              className="rounded-full border border-[var(--os-border)] px-2 py-0.5 text-xs text-foreground hover:border-accent"
              onClick={() => {
                setBody((b) => b.replace(/@([a-z]*)$/i, `@${p.full_name} `));
                area.current?.focus();
              }}
            >
              @{p.full_name}
            </button>
          ))}
        </div>
      ) : null}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <input ref={fileInput} type="file" multiple hidden onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])} />
        <button type="button" aria-label="Attach files" onClick={() => fileInput.current?.click()} className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[var(--os-border)] text-muted-foreground hover:text-foreground">
          <Paperclip className="size-4" />
        </button>
        <button
          type="button"
          aria-label={dictation.state === "recording" ? "Stop dictation" : "Dictate a message"}
          disabled={dictation.state === "transcribing"}
          onClick={dictation.toggle}
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg border border-[var(--os-border)] ${dictation.state === "recording" ? "bg-destructive text-destructive-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          {dictation.state === "transcribing" ? <Loader2 className="size-4 animate-spin" /> : dictation.state === "recording" ? <Square className="size-3.5" /> : <Mic className="size-4" />}
        </button>
        <textarea
          ref={area}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send.mutate();
            }
          }}
          rows={1}
          placeholder="Message the team — type @ to mention"
          aria-label="Message"
          className="max-h-40 min-h-10 flex-1 resize-y rounded-lg border border-[var(--os-border)] bg-transparent px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <OsButton type="submit" aria-label="Send" disabled={send.isPending || (!body.trim() && files.length === 0)}>
          {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </OsButton>
      </form>
      {dictation.error ? <p role="alert" className="mt-2 text-xs text-destructive">{dictation.error}</p> : null}
      {dictation.state === "recording" ? <p className="mt-2 text-xs text-muted-foreground">Listening… tap stop, then review before sending.</p> : null}
      {send.error ? <p role="alert" className="mt-2 text-xs text-destructive">Not sent: {send.error.message}</p> : null}
    </div>
  );
}

function EditForm({ msg, onSave }: { msg: Msg; onSave: (body: string) => void }) {
  const [body, setBody] = useState(msg.body);
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (body.trim()) onSave(body.trim()); }}>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} aria-label="Message" className="w-full rounded-lg border border-[var(--os-border)] bg-transparent p-2 text-sm" />
      <OsButton type="submit">Save</OsButton>
    </form>
  );
}

function DecisionDialog({ msg, thread, onClose, onSave }: {
  msg: Msg | null;
  thread: { kind: string; related_type: string | null; related_id: string | null; related_label: string | null };
  onClose: () => void;
  onSave: (ref: DecisionRef | null) => void;
}) {
  const [choice, setChoice] = useState("");
  const options = useQuery({
    queryKey: ["team-decision-options", thread.related_type, thread.related_id],
    enabled: Boolean(msg),
    queryFn: async () => {
      const out: DecisionRef[] = [];
      if (!thread.related_type || !thread.related_id) return out;
      out.push({ type: thread.related_type, id: thread.related_id, label: thread.related_label ?? thread.related_type });
      let estimateIds: string[] = [];
      if (thread.related_type === "estimate") estimateIds = [thread.related_id];
      let oppId: string | null = thread.related_type === "opportunity" ? thread.related_id : null;
      if (thread.related_type === "project") {
        const { data: p } = await supabase.from("projects").select("opportunity_id").eq("id", thread.related_id).maybeSingle();
        oppId = p?.opportunity_id ?? null;
        const { data: cos } = await supabase.from("change_orders").select("id, code, description").eq("project_id", thread.related_id).limit(30);
        for (const c of cos ?? []) out.push({ type: "change_order", id: c.id, label: `Change order ${c.code ?? ""} — ${c.description ?? ""}`.slice(0, 90) });
      }
      if (oppId) {
        const { data: es } = await supabase.from("estimates").select("id").eq("opportunity_id", oppId).limit(10);
        estimateIds = [...estimateIds, ...(es ?? []).map((e) => e.id)];
      }
      if (estimateIds.length) {
        const { data: vs } = await supabase.from("estimate_versions").select("id, estimate_id, version_number").in("estimate_id", estimateIds).order("version_number", { ascending: false });
        const latest = new Map<string, { id: string; version_number: number }>();
        for (const v of vs ?? []) if (!latest.has(v.estimate_id)) latest.set(v.estimate_id, v);
        const versionIds = [...latest.values()].map((v) => v.id);
        for (const v of latest.values()) out.push({ type: "proposal", id: v.id, label: `Estimate / proposal v${v.version_number}` });
        if (versionIds.length) {
          const { data: scopes } = await supabase.from("estimate_scopes").select("id, name").in("version_id", versionIds);
          const scopeName = new Map((scopes ?? []).map((s) => [s.id, s.name]));
          const scopeIds = [...scopeName.keys()];
          if (scopeIds.length) {
            const { data: lines } = await supabase.from("estimate_cost_lines").select("id, description, scope_id").in("scope_id", scopeIds).limit(80);
            for (const l of lines ?? []) out.push({ type: "estimate_line", id: l.id, label: `Estimate line: ${scopeName.get(l.scope_id) ?? ""} — ${l.description}`.slice(0, 100) });
          }
        }
      }
      return out;
    },
  });
  const list = options.data ?? [];
  return (
    <Dialog open={Boolean(msg)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Mark as team decision</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{DECISION_LABEL}. It shows on the project timeline and Ask DPG can find it. Customer approvals still go through the proposal and change-order steps.</p>
        <p className="rounded-lg border border-[var(--os-border)] p-2 text-sm text-foreground">{msg?.body}</p>
        <label className="block text-xs font-semibold text-muted-foreground">
          Link to (optional)
          <select value={choice} onChange={(e) => setChoice(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[var(--os-border)] bg-transparent px-2 text-sm">
            <option value="">No link</option>
            {list.map((o) => <option key={`${o.type}:${o.id}`} value={`${o.type}:${o.id}`}>{o.label}</option>)}
          </select>
        </label>
        <OsButton onClick={() => onSave(list.find((o) => `${o.type}:${o.id}` === choice) ?? null)}><Flag className="size-4" /> Mark decision</OsButton>
      </DialogContent>
    </Dialog>
  );
}

function NewConversationDialog({ open, onOpenChange, me, people, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; me: string; people: Person[]; onCreated: (id: string) => void }) {
  const [mode, setMode] = useState<"dm" | "group">("dm");
  const [who, setWho] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const others = people.filter((p) => p.id !== me);
  const create = useMutation({
    mutationFn: async () => {
      if (mode === "dm") {
        const { data, error } = await supabase.rpc("start_direct_thread", { _other: who[0] ?? "" });
        if (error) throw error;
        return data as string;
      }
      const { data, error } = await supabase.rpc("create_group_thread", { _title: title, _members: who });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (id) => {
      onOpenChange(false);
      setWho([]);
      setTitle("");
      onCreated(id);
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>New conversation</DialogTitle></DialogHeader>
        <div className="flex gap-2">
          <OsButton variant={mode === "dm" ? "primary" : "ghost"} onClick={() => { setMode("dm"); setWho([]); }}>Direct message</OsButton>
          <OsButton variant={mode === "group" ? "primary" : "ghost"} onClick={() => setMode("group")}>Group</OsButton>
        </div>
        {mode === "group" ? (
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Group name" aria-label="Group name" className="h-10 w-full rounded-lg border border-[var(--os-border)] bg-transparent px-3 text-sm" />
        ) : null}
        <ul className="max-h-64 divide-y divide-[var(--os-border)] overflow-y-auto rounded-lg border border-[var(--os-border)]">
          {others.map((p) => {
            const on = who.includes(p.id);
            return (
              <li key={p.id}>
                <button
                  onClick={() => setWho(mode === "dm" ? [p.id] : on ? who.filter((x) => x !== p.id) : [...who, p.id])}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${on ? "bg-accent/10 text-foreground" : "text-foreground"}`}
                >
                  {p.full_name}
                  {on ? <span className="text-xs text-accent">Selected</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
        <OsButton disabled={create.isPending || who.length === 0 || (mode === "group" && !title.trim())} onClick={() => create.mutate()}>
          {create.isPending ? <Loader2 className="size-4 animate-spin" /> : null} Start
        </OsButton>
        {create.error ? <p role="alert" className="text-xs text-destructive">{create.error.message}</p> : null}
      </DialogContent>
    </Dialog>
  );
}
