import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DefaultChatTransport, type UIMessage } from "ai";

import { supabase } from "@/integrations/supabase/client";

export type AssistantThread = {
  id: string;
  title: string;
  context_type: string | null;
  context_id: string | null;
  created_at: string;
  updated_at: string;
};

const THREADS_KEY = ["assistant", "threads"];

export function assistantThreadsQueryOptions() {
  return queryOptions({
    queryKey: THREADS_KEY,
    queryFn: async (): Promise<AssistantThread[]> => {
      const { data, error } = await supabase
        .from("assistant_conversations")
        .select("id, title, context_type, context_id, created_at, updated_at")
        .order("updated_at", { ascending: false })
        .limit(50);
      if (error) throw new Error(error.message);
      return (data ?? []) as AssistantThread[];
    },
  });
}

export function assistantThreadQueryOptions(threadId: string) {
  return queryOptions({
    queryKey: ["assistant", "thread", threadId],
    queryFn: async (): Promise<AssistantThread | null> => {
      const { data, error } = await supabase
        .from("assistant_conversations")
        .select("id, title, context_type, context_id, created_at, updated_at")
        .eq("id", threadId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as AssistantThread | null;
    },
  });
}

export function assistantMessagesQueryOptions(threadId: string) {
  return queryOptions({
    queryKey: ["assistant", "messages", threadId],
    staleTime: 0,
    queryFn: async (): Promise<UIMessage[]> => {
      const { data, error } = await supabase
        .from("assistant_messages")
        .select("content, created_at")
        .eq("conversation_id", threadId)
        .order("created_at", { ascending: true })
        .limit(500);
      if (error) throw new Error(error.message);
      return latestMessageVersions(
        (data ?? []).map((row) => row.content as unknown as UIMessage),
      );
    },
  });
}

export function useAssistantThreads() {
  return useQuery(assistantThreadsQueryOptions());
}

export function useAssistantThread(threadId: string) {
  return useQuery(assistantThreadQueryOptions(threadId));
}

export function useAssistantMessages(threadId: string) {
  return useQuery(assistantMessagesQueryOptions(threadId));
}

export function useCreateAssistantThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title?: string; contextType?: string; contextId?: string } = {}) => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Please sign in again.");
      const { data, error } = await supabase
        .from("assistant_conversations")
        .insert({
          owner_id: userData.user.id,
          title: input.title?.trim() || "New conversation",
          context_type: input.contextType ?? null,
          context_id: input.contextId ?? null,
        })
        .select("id, title, context_type, context_id, created_at, updated_at")
        .single();
      if (error) throw new Error(error.message);
      return data as AssistantThread;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: THREADS_KEY }),
  });
}

export function useRenameAssistantThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; title: string }) => {
      const { error } = await supabase
        .from("assistant_conversations")
        .update({ title: input.title.trim().slice(0, 120) || "Untitled conversation" })
        .eq("id", input.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: THREADS_KEY }),
  });
}

export function useDeleteAssistantThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("assistant_conversations").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: THREADS_KEY }),
  });
}

/**
 * Talks to the streaming endpoint with the signed-in person's own token, read
 * fresh on every send so a refreshed session never breaks the conversation.
 */
export function createAssistantTransport(conversationId: string) {
  return new DefaultChatTransport<UIMessage>({
    api: "/api/chat",
    headers: async () => {
      const { data } = await supabase.auth.getSession();
      return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
    },
    body: async () => ({ conversationId }),
  });
}

/**
 * Messages are stored append-only. When a message is updated (for example an
 * approval card that was later approved), a newer copy with the same id is
 * appended; keep the first position and the latest content.
 */
export function latestMessageVersions(rows: UIMessage[]): UIMessage[] {
  const order: string[] = [];
  const latest = new Map<string, UIMessage>();
  for (const m of rows) {
    if (!m || typeof m.id !== "string") continue;
    if (!latest.has(m.id)) order.push(m.id);
    latest.set(m.id, m);
  }
  return order.map((id) => latest.get(id)!);
}
