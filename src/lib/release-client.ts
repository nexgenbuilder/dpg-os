import { supabase as liveClient } from "@/integrations/supabase/client";
import { withReleaseSchema } from "./release-schema";

// The existing session-scoped client, with source contracts for pending SQL.
// Missing database objects still fail normally; no activation or fallback writes.
export const supabase = withReleaseSchema(liveClient);