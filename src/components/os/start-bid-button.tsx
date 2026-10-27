import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { DraftingCompass, Loader2 } from "lucide-react";
import { OsButton } from "./os-form";
import { useCanWrite } from "@/lib/os-permissions";
import { startBidSession, type BidStartInput } from "@/lib/estimating/bid-sessions";

export function StartBidButton({ input, label = "Start bid with AI" }: { input: BidStartInput; label?: string }) {
  const { data: canWrite = false } = useCanWrite("estimating");
  const navigate = useNavigate();
  const client = useQueryClient();
  const start = useMutation({
    mutationFn: () => startBidSession(input),
    onSuccess: async (session) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["bid-sessions"] }),
        client.invalidateQueries({ queryKey: ["assistant", "threads"] }),
        client.invalidateQueries({ queryKey: ["proposal-index"] }),
        client.invalidateQueries({ queryKey: ["os-estimates"] }),
      ]);
      await navigate({ to: "/os/estimating/$id", params: { id: session.estimate_id }, search: { version: session.version_id, bid: true } });
    },
  });
  if (!canWrite) return null;
  return (
    <div className="min-w-0">
      <OsButton variant="ghost" disabled={start.isPending} onClick={() => start.mutate()}>
        {start.isPending ? <Loader2 className="size-4 animate-spin" /> : <DraftingCompass className="size-4" />}
        {start.isPending ? "Opening bid…" : label}
      </OsButton>
      {start.error ? <p role="alert" className="mt-2 max-w-sm text-xs text-destructive">{start.error.message}</p> : null}
    </div>
  );
}