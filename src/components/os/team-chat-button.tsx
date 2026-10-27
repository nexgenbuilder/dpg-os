import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, MessagesSquare } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { OsButton } from "./os-form";

/** Opens (or creates once) the internal team thread for a project, opportunity or bid. */
export function TeamChatButton({ type, id, label }: { type: "project" | "opportunity" | "estimate"; id: string; label: string }) {
  const navigate = useNavigate();
  const open = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("get_record_thread", { _type: type, _id: id, _label: label });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (thread) => navigate({ to: "/os/messages", search: { thread } }),
  });
  return (
    <div className="min-w-0">
      <OsButton variant="ghost" disabled={open.isPending} onClick={() => open.mutate()}>
        {open.isPending ? <Loader2 className="size-4 animate-spin" /> : <MessagesSquare className="size-4" />}
        Team chat
      </OsButton>
      {open.error ? <p role="alert" className="mt-2 text-xs text-destructive">{open.error.message}</p> : null}
    </div>
  );
}
