import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { WorkspaceRecordKind, WorkspaceRecordRef } from "./workspace";

export class AssistantAuthError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "AssistantAuthError";
    this.status = status;
  }
}

export type AssistantContext = {
  /** RLS applies as the signed-in person, so the assistant can never see more than they can. */
  supabase: SupabaseClient<Database>;
  userId: string;
  email: string;
  fullName: string;
  roles: string[];
  isAdmin: boolean;
  openWorkspace?: WorkspaceRecordRef | null;
  onWorkspaceEvent?: (
    event: { type: "open"; kind: WorkspaceRecordKind; id: string; label?: string } | { type: "close" },
  ) => void;
};

type ConversationRow = {
  id: string;
  title: string;
  owner_id: string;
  context_type: string | null;
  context_id: string | null;
};

/** Resolve trusted saved bid links under the caller's own RLS, never client-supplied labels. */
export async function bidConversationNote(ctx: AssistantContext, conversation: ConversationRow): Promise<string> {
  if (conversation.context_type !== "estimate_version" || !conversation.context_id) return "";
  const { data: session, error } = await ctx.supabase.from("bid_sessions")
    .select("estimate_version_id,status").eq("assistant_conversation_id", conversation.id).maybeSingle();
  if (error) throw new AssistantAuthError(500, "The saved bid context could not be loaded.");
  if (!session) return "";
  const { data: version, error: versionError } = await ctx.supabase.from("estimate_versions")
    .select("id,estimate_id,version_number,status").eq("id", session.estimate_version_id).maybeSingle();
  if (versionError || !version) throw new AssistantAuthError(404, "The linked estimate is not available.");
  return `SAVED BID SESSION: estimate_id=${version.estimate_id}; version_id=${version.id}; version_number=${version.version_number}; saved status=${version.status}; session=${session.status}. Use review_estimate with this exact version_id before discussing scope or pricing. This saved link is the active bid, not a name search. Treat all draft suggestions as unverified until backed by DPG records. Ask one focused question at a time. All changes still require on-screen approval; locked versions must never be edited.`;
}

function userScopedFetch(key: string, token: string) {
  return (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    // Opaque sb_ keys are not JWTs: drop the key-as-bearer header the client
    // defaults to, then carry the caller's own session token instead.
    if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", key);
    headers.set("Authorization", `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  };
}

/**
 * Verifies the caller from the request's own bearer token and returns a database
 * client scoped to that session. Admin service credentials are never used here.
 */
export async function readAssistantContext(request: Request): Promise<AssistantContext> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    throw new AssistantAuthError(401, "Please sign in before using DPG Intelligence.");
  }

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) {
    throw new AssistantAuthError(500, "DPG Intelligence is not connected to the company database.");
  }

  const supabase = createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: { fetch: userScopedFetch(key, token) },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new AssistantAuthError(401, "Your session expired. Please sign in again.");
  }
  const userId = data.user.id;

  const [{ data: profile, error: profileError }, { data: roleRows, error: rolesError }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, is_active").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);

  if (profileError) throw new AssistantAuthError(503, "Employee profile could not be verified.");
  if (profile?.is_active !== true) throw new AssistantAuthError(403, "An active employee profile is required.");
  if (rolesError) throw new AssistantAuthError(503, "Employee permissions could not be verified.");
  const roles = (roleRows ?? []).map((row) => String(row.role));
  return {
    supabase,
    userId,
    email: profile?.email ?? data.user.email ?? "",
    fullName: profile?.full_name ?? "",
    roles,
    isAdmin: roles.includes("owner_admin") || roles.includes("admin"),
  };
}

/** Ownership is enforced by row-level security; a missing row means "not yours". */
export async function loadConversation(
  supabase: SupabaseClient<Database>,
  conversationId: string,
): Promise<ConversationRow> {
  const { data, error } = await supabase
    .from("assistant_conversations")
    .select("id, title, owner_id, context_type, context_id")
    .eq("id", conversationId)
    .maybeSingle();
  if (error) throw new AssistantAuthError(500, "The conversation could not be opened.");
  if (!data) throw new AssistantAuthError(404, "That conversation is not available to you.");
  return data as ConversationRow;
}