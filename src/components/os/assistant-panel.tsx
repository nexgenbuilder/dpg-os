import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { DraftingCompassIcon, Expand, PanelRightOpen, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  assistantMessagesQueryOptions,
  useCreateAssistantThread,
} from "@/lib/assistant/conversations";
import {
  formatWorkspaceParam,
  workspaceRecordKey,
  type WorkspaceRecordRef,
} from "@/lib/assistant/workspace";
import { cn } from "@/lib/utils";

import { AssistantChat } from "./assistant-chat";
import { AssistantRail } from "./assistant-rail";
import { WorkspacePane } from "./workspace-pane";

const RECORD_KINDS: Record<string, string> = {
  leads: "Lead",
  projects: "Project",
  opportunities: "Opportunity",
  properties: "Property",
  contacts: "Contact",
  companies: "Company",
  estimating: "Estimate",
};

function recordContext(pathname: string) {
  const match = pathname.match(/^\/os\/([a-z]+)\/([0-9a-f-]{36})/i);
  if (!match) return null;
  const kind = RECORD_KINDS[match[1] ?? ""];
  return kind && match[2] ? { contextType: kind, contextId: match[2] } : null;
}

const ACTIVE_KEY = "dpg-assistant-panel-thread";

/** Floating DPG Intelligence launcher available on every portal screen. */
export function AssistantLauncher() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [activeRecord, setActiveRecord] = useState<WorkspaceRecordRef | null>(null);
  const [tabs, setTabs] = useState<WorkspaceRecordRef[]>([]);
  const [mobileTab, setMobileTab] = useState<"chat" | "workspace">("chat");
  const create = useCreateAssistantThread();
  const context = recordContext(pathname);

  useEffect(() => {
    const saved = window.localStorage.getItem(ACTIVE_KEY);
    if (saved) setThreadId(saved);
  }, []);

  const choose = (id: string | null) => {
    setThreadId(id);
    setShowList(false);
    if (id) window.localStorage.setItem(ACTIVE_KEY, id);
    else window.localStorage.removeItem(ACTIVE_KEY);
  };

  const startNew = () =>
    create.mutate(
      context ? { ...context, title: `About this ${context.contextType.toLowerCase()}` } : {},
      { onSuccess: (thread) => choose(thread.id) },
    );

  const openRecord = useCallback((ref: WorkspaceRecordRef) => {
    setWorkspaceOpen(true);
    setActiveRecord(ref);
    setTabs((prev) => {
      const key = workspaceRecordKey(ref);
      const exists = prev.some((t) => workspaceRecordKey(t) === key);
      return exists ? prev.map((t) => (workspaceRecordKey(t) === key ? { ...t, ...ref } : t)) : [...prev.slice(-5), ref];
    });
  }, []);

  const closeWorkspace = useCallback(() => {
    setWorkspaceOpen(false);
    setActiveRecord(null);
    setMobileTab("chat");
  }, []);

  if (pathname.startsWith("/os/ask")) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg transition-transform hover:scale-[1.03] lg:right-6 lg:bottom-6"
        aria-label="Open DPG Intelligence"
      >
        <DraftingCompassIcon className="size-4" />
        <span className="hidden sm:inline">Ask DPG</span>
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className={cn(
            "os-root flex w-full flex-col gap-0 border-[var(--os-border)] bg-[var(--os-panel)] p-0 text-foreground [&>button]:hidden",
            workspaceOpen ? "sm:max-w-5xl" : "sm:max-w-xl",
          )}
        >
          <SheetTitle className="sr-only">DPG Intelligence</SheetTitle>
          <div className="flex items-center gap-2 border-b border-[var(--os-border)] px-3 py-2">
            <Button size="sm" variant="ghost" onClick={() => setShowList((v) => !v)}>
              {showList ? "Back to chat" : "Conversations"}
            </Button>
            <Button size="sm" variant="outline" className="gap-1" onClick={startNew} disabled={create.isPending}>
              <Plus className="size-3.5" /> New
            </Button>
            {threadId && !showList ? (
              <Button size="sm" variant={workspaceOpen ? "secondary" : "ghost"} className="gap-1" onClick={() => setWorkspaceOpen((v) => !v)}>
                <PanelRightOpen className="size-3.5" /> Workspace
              </Button>
            ) : null}
            {threadId ? (
              <Button asChild size="sm" variant="ghost" className="ml-auto gap-1">
                <Link
                  to="/os/ask/$threadId"
                  params={{ threadId }}
                  search={{ ask: "", ws: formatWorkspaceParam(activeRecord) }}
                  onClick={() => setOpen(false)}
                >
                  <Expand className="size-3.5" /> Full screen
                </Link>
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" className={threadId ? "" : "ml-auto"} onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
          {showList ? (
            <AssistantRail
              activeThreadId={threadId ?? undefined}
              onSelect={choose}
              newContext={context ? { ...context, title: `About this ${context.contextType.toLowerCase()}` } : undefined}
              className="min-h-0 flex-1 rounded-none border-0 lg:w-full"
            />
          ) : threadId ? (
            <div className="flex min-h-0 flex-1 flex-col">
              {workspaceOpen ? (
                <div className="flex items-center gap-1 border-b border-[var(--os-border)] px-3 py-1.5 lg:hidden">
                  <Button size="sm" variant={mobileTab === "chat" ? "default" : "outline"} onClick={() => setMobileTab("chat")}>Chat</Button>
                  <Button size="sm" variant={mobileTab === "workspace" ? "default" : "outline"} onClick={() => setMobileTab("workspace")}>Workspace</Button>
                </div>
              ) : null}
              <div className="flex min-h-0 flex-1 gap-2 p-2">
                <div className={workspaceOpen && mobileTab === "workspace" ? "hidden min-h-0 flex-1 flex-col lg:flex" : "flex min-h-0 flex-1 flex-col"}>
                  <PanelThread
                    threadId={threadId}
                    onMissing={() => choose(null)}
                    contextLabel={context ? `this ${context.contextType.toLowerCase()}` : null}
                    openWorkspace={activeRecord}
                    onOpenWorkspace={openRecord}
                    onCloseWorkspace={closeWorkspace}
                  />
                </div>
                {workspaceOpen ? (
                  <div className={mobileTab === "chat" ? "hidden min-h-0 flex-1 flex-col lg:flex" : "flex min-h-0 flex-1 flex-col"}>
                    <WorkspacePane
                      active={activeRecord}
                      tabs={tabs}
                      expanded={false}
                      onSelect={openRecord}
                      onCloseTab={(ref) => setTabs((prev) => prev.filter((t) => workspaceRecordKey(t) !== workspaceRecordKey(ref)))}
                      onClosePane={closeWorkspace}
                      onToggleExpand={() => {}}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <DraftingCompassIcon className="size-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                {context
                  ? `Start a conversation about this ${context.contextType.toLowerCase()}, or pick a saved one.`
                  : "Start a conversation, or pick a saved one. Type, dictate, or talk."}
              </p>
              <Button onClick={startNew} disabled={create.isPending}>Start a conversation</Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function PanelThread({
  threadId,
  onMissing,
  contextLabel,
  openWorkspace,
  onOpenWorkspace,
  onCloseWorkspace,
}: {
  threadId: string;
  onMissing: () => void;
  contextLabel: string | null;
  openWorkspace: WorkspaceRecordRef | null;
  onOpenWorkspace: (ref: WorkspaceRecordRef) => void;
  onCloseWorkspace: () => void;
}) {
  const messages = useQuery(assistantMessagesQueryOptions(threadId));
  useEffect(() => {
    if (messages.isError) onMissing();
  }, [messages.isError, onMissing]);
  if (messages.isPending) {
    return <p className="p-6 text-sm text-muted-foreground">Loading conversation…</p>;
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AssistantChat
        key={threadId}
        threadId={threadId}
        initialMessages={messages.data ?? []}
        contextLabel={contextLabel}
        openWorkspace={openWorkspace}
        onOpenWorkspace={onOpenWorkspace}
        onCloseWorkspace={onCloseWorkspace}
      />
    </div>
  );
}
