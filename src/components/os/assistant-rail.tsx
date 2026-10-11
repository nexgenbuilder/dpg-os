import { Link, useNavigate } from "@tanstack/react-router";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useAssistantThreads,
  useCreateAssistantThread,
  useDeleteAssistantThread,
  useRenameAssistantThread,
} from "@/lib/assistant/conversations";
import { cn } from "@/lib/utils";

import { relativeDays } from "./os-ui";

export function AssistantRail({
  activeThreadId,
  className,
  onSelect,
  newContext,
}: {
  activeThreadId?: string | undefined;
  className?: string;
  /** When set (side panel), picking a thread stays on the current screen. */
  onSelect?: (threadId: string | null) => void;
  newContext?: { contextType?: string; contextId?: string; title?: string } | undefined;
}) {
  const navigate = useNavigate();
  const threads = useAssistantThreads();
  const create = useCreateAssistantThread();
  const rename = useRenameAssistantThread();
  const remove = useDeleteAssistantThread();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const startNew = () => {
    create.mutate(
      newContext ?? {},
      {
        onSuccess: (thread) =>
          onSelect
            ? onSelect(thread.id)
            : navigate({ to: "/os/ask/$threadId", params: { threadId: thread.id }, search: { ask: "" } }),
      },
    );
  };

  const commitRename = (id: string) => {
    const title = draft.trim();
    setEditingId(null);
    if (title) rename.mutate({ id, title });
  };

  return (
    <aside
      className={cn(
        "os-panel flex w-full min-w-0 flex-col rounded-xl border border-[var(--os-border)] bg-[var(--os-card)] p-3 lg:w-72 lg:shrink-0",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Conversations
        </p>
        <Button
          size="sm"
          variant="outline"
          className="h-7 gap-1 px-2 text-xs"
          onClick={startNew}
          disabled={create.isPending}
        >
          <Plus className="size-3.5" />
          New
        </Button>
      </div>

      {threads.isPending ? (
        <p className="px-1 py-6 text-sm text-muted-foreground">Loading conversations…</p>
      ) : threads.isError ? (
        <p className="px-1 py-6 text-sm text-destructive">
          Conversations could not be loaded. Please sign in again.
        </p>
      ) : threads.data.length === 0 ? (
        <p className="px-1 py-6 text-sm text-muted-foreground">
          No conversations yet. Start one and it will be saved here.
        </p>
      ) : (
        <div className="os-scroll min-h-0 flex-1 space-y-1 overflow-y-auto">
          {threads.data.map((thread) => {
            const active = thread.id === activeThreadId;
            const editing = editingId === thread.id;
            return (
              <div
                key={thread.id}
                className={cn(
                  "group flex items-center gap-1 rounded-lg px-1.5 py-1",
                  active ? "bg-[var(--os-surface)]" : "hover:bg-[var(--os-surface)]",
                )}
              >
                {editing ? (
                  <>
                    <Input
                      autoFocus
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") commitRename(thread.id);
                        if (event.key === "Escape") setEditingId(null);
                      }}
                      className="h-8 min-w-0 flex-1 text-sm"
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0"
                      onClick={() => commitRename(thread.id)}
                      aria-label="Save name"
                    >
                      <Check className="size-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel rename"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </>
                ) : (
                  <>
                    {onSelect ? (
                      <button
                        type="button"
                        onClick={() => onSelect(thread.id)}
                        className={cn(
                          "min-w-0 flex-1 truncate py-1 text-left text-sm",
                          active ? "font-medium text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {thread.title || "Untitled conversation"}
                      </button>
                    ) : (
                      <Link
                        to="/os/ask/$threadId"
                        params={{ threadId: thread.id }}
                        search={{ ask: "" }}
                        className={cn(
                          "min-w-0 flex-1 truncate py-1 text-sm",
                          active ? "font-medium text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {thread.title || "Untitled conversation"}
                      </Link>
                    )}
                    <span className="shrink-0 text-[11px] text-muted-foreground/70">
                      {relativeDays(thread.updated_at)}
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                      onClick={() => {
                        setEditingId(thread.id);
                        setDraft(thread.title);
                      }}
                      aria-label="Rename conversation"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                      onClick={() =>
                        remove.mutate(thread.id, {
                          onSuccess: () => {
                            if (!active) return;
                            if (onSelect) onSelect(null);
                            else navigate({ to: "/os/ask" });
                          },
                        })
                      }
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
