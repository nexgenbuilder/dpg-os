import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { PanelRightOpen } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { AssistantChat } from "@/components/os/assistant-chat";
import { AssistantRail } from "@/components/os/assistant-rail";
import { WorkspacePane } from "@/components/os/workspace-pane";
import { Button } from "@/components/ui/button";
import {
  assistantMessagesQueryOptions,
  assistantThreadQueryOptions,
} from "@/lib/assistant/conversations";
import {
  formatWorkspaceParam,
  parseWorkspaceParam,
  workspaceRecordKey,
  type WorkspaceRecordRef,
} from "@/lib/assistant/workspace";

export const Route = createFileRoute("/_authenticated/os/ask/$threadId")({
  staticData: { sitemap: false },
  validateSearch: (search): { ask: string; ws?: string } => {
    const s = search as { ask?: unknown; ws?: unknown };
    const ask = typeof s?.ask === "string" ? s.ask.slice(0, 500) : "";
    const ws = typeof s?.ws === "string" ? s.ws.slice(0, 120) : "";
    return ws ? { ask, ws } : { ask };
  },
  loader: async ({ context, params }) => {
    const thread = await context.queryClient.ensureQueryData(
      assistantThreadQueryOptions(params.threadId),
    );
    if (!thread) throw redirect({ to: "/os/ask" });
    await context.queryClient.ensureQueryData(assistantMessagesQueryOptions(params.threadId));
  },
  head: () => ({
    meta: [
      { title: "DPG Intelligence · DPG OS" },
      {
        name: "description",
        content: "Ask DPG Intelligence about pipeline, customers, projects, materials and money.",
      },
    ],
  }),
  component: AssistantThreadPage,
});

function AssistantThreadPage() {
  const { threadId } = Route.useParams();
  const { ask, ws } = Route.useSearch();
  const navigate = useNavigate({ from: "/os/ask/$threadId" });
  const thread = useSuspenseQuery(assistantThreadQueryOptions(threadId));
  const messages = useSuspenseQuery(assistantMessagesQueryOptions(threadId));
  const contextType = thread.data?.context_type;

  const urlRecord = parseWorkspaceParam(ws);
  const [paneOpen, setPaneOpen] = useState(Boolean(urlRecord));
  const [tabs, setTabs] = useState<WorkspaceRecordRef[]>(urlRecord ? [urlRecord] : []);
  const [expanded, setExpanded] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chat" | "workspace">("chat");
  const [hasUpdate, setHasUpdate] = useState(false);
  const [splitPct, setSplitPct] = useState(50);

  useEffect(() => {
    const savedSplit = Number(window.localStorage.getItem("dpg-ask-split-pct"));
    if (Number.isFinite(savedSplit) && savedSplit >= 30 && savedSplit <= 70) setSplitPct(savedSplit);
    if (!urlRecord) {
      const saved = parseWorkspaceParam(window.localStorage.getItem(`dpg-ask-ws-${threadId}`));
      if (saved) {
        setTabs([saved]);
        setPaneOpen(true);
        void navigate({ search: (prev) => ({ ...prev, ws: formatWorkspaceParam(saved) }), replace: true });
      }
    }
  }, [threadId]);

  const openRecord = useCallback(
    (ref: WorkspaceRecordRef) => {
      setPaneOpen(true);
      setHasUpdate(true);
      setTabs((prev) => {
        const key = workspaceRecordKey(ref);
        const existing = prev.find((t) => workspaceRecordKey(t) === key);
        if (existing) return prev.map((t) => (workspaceRecordKey(t) === key ? { ...t, ...ref } : t));
        return [...prev.slice(-5), ref];
      });
      const param = formatWorkspaceParam(ref);
      window.localStorage.setItem(`dpg-ask-ws-${threadId}`, param);
      void navigate({ search: (prev) => ({ ...prev, ws: param }), replace: true });
    },
    [navigate, threadId],
  );

  const closePane = useCallback(() => {
    setPaneOpen(false);
    setExpanded(false);
    setMobileTab("chat");
    window.localStorage.removeItem(`dpg-ask-ws-${threadId}`);
    void navigate({ search: (prev) => ({ ...prev, ws: "" }), replace: true });
  }, [navigate, threadId]);

  const closeTab = useCallback(
    (ref: WorkspaceRecordRef) => {
      const key = workspaceRecordKey(ref);
      setTabs((prev) => {
        const next = prev.filter((t) => workspaceRecordKey(t) !== key);
        if (urlRecord && workspaceRecordKey(urlRecord) === key) {
          const fallback = next[next.length - 1] ?? null;
          if (fallback) openRecord(fallback);
          else closePane();
        }
        return next;
      });
    },
    [urlRecord, openRecord, closePane],
  );

  const activeRecord = urlRecord ? (tabs.find((t) => workspaceRecordKey(t) === workspaceRecordKey(urlRecord)) ?? urlRecord) : null;

  return (
    <div className="flex min-h-0 flex-col gap-3 lg:flex-row">
      <AssistantRail
        activeThreadId={threadId}
        className="max-h-56 lg:sticky lg:top-24 lg:h-[calc(100dvh-11rem)] lg:max-h-none"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          {paneOpen ? (
            <div className="flex items-center gap-1 lg:hidden">
              <Button size="sm" variant={mobileTab === "chat" ? "default" : "outline"} onClick={() => setMobileTab("chat")}>
                Chat
              </Button>
              <Button
                size="sm"
                variant={mobileTab === "workspace" ? "default" : "outline"}
                className="relative"
                onClick={() => {
                  setMobileTab("workspace");
                  setHasUpdate(false);
                }}
              >
                Workspace
                {hasUpdate && mobileTab !== "workspace" ? (
                  <span className="ml-1.5 inline-block size-2 rounded-full bg-primary" />
                ) : null}
              </Button>
            </div>
          ) : (
            <div />
          )}
          {!paneOpen ? (
            <Button size="sm" variant="outline" className="ml-auto gap-1.5" onClick={() => setPaneOpen(true)}>
              <PanelRightOpen className="size-3.5" /> Open workspace
            </Button>
          ) : null}
        </div>

        <div className="flex h-[calc(100dvh-16rem)] min-h-[26rem] min-w-0 gap-3 lg:h-[calc(100dvh-12rem)] lg:min-h-0">
          {!expanded ? (
            <div
              className={paneOpen && mobileTab === "workspace" ? "hidden min-h-0 min-w-0 flex-1 flex-col lg:flex" : "flex min-h-0 min-w-0 flex-1 flex-col"}
              style={paneOpen ? { flexBasis: `${splitPct}%` } : undefined}
            >
              <AssistantChat
                key={threadId}
                threadId={threadId}
                initialMessages={messages.data}
                autoSend={ask || null}
                contextLabel={contextType ? `this ${String(contextType).toLowerCase()}` : null}
                openWorkspace={activeRecord}
                onOpenWorkspace={openRecord}
                onCloseWorkspace={closePane}
              />
            </div>
          ) : null}

          {paneOpen ? (
            <div
              className={mobileTab === "chat" && !expanded ? "hidden min-h-0 min-w-0 flex-1 flex-col lg:flex" : "flex min-h-0 min-w-0 flex-1 flex-col"}
              style={!expanded ? { flexBasis: `${100 - splitPct}%` } : undefined}
            >
              <WorkspacePane
                active={activeRecord}
                tabs={tabs}
                expanded={expanded}
                onSelect={openRecord}
                onCloseTab={closeTab}
                onClosePane={closePane}
                onToggleExpand={() => setExpanded((v) => !v)}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
