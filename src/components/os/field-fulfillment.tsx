import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { withReleaseSchema } from "@/lib/release-schema";
import { useCanWrite } from "@/lib/os-permissions";
import {
  availableSteps,
  validateMovement,
  eventLabels,
  type EventKind,
  type MatchedSupply,
} from "@/lib/field-supply";

const refs = {
  request: "Internal request reference",
  ordered: "Supplier order number",
  received: "Delivery ticket",
  returned: "Return receipt",
  credited: "Credit memo number",
};
const records = {
  request: "Requested",
  ordered: "Ordered",
  received: "Delivered",
  returned: "Returned",
  credited: "Credited",
};
const help = {
  request:
    "Check stock and previous orders. This saves one internal request for this line. Nothing is sent.",
  ordered: "Only record an order already placed with the supplier. This does not place an order.",
  received:
    "Record what arrived on site. Confirm any installation separately in Project Materials.",
  returned: "Record unused material handed back to the supplier. Credit is tracked separately.",
  credited:
    "Record the quantity covered by a supplier credit memo. This does not post a payment or refund.",
};
export function Fulfillment({ row }: { row: MatchedSupply }) {
  const inventory = useCanWrite("inventory").data === true;
  const qc = useQueryClient();
  const f = row.fulfillment,
    unit = row.purchase_unit;
  const steps = availableSteps(row);
  const [kind, setKind] = useState<EventKind | null>(null);
  const [quantity, setQuantity] = useState(""),
    [reference, setReference] = useState(""),
    [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  function begin(k: EventKind) {
    setKind(k);
    setReference("");
    setQuantity(k === "request" ? row.purchase_quantity : "");
    setReview(false);
    setError("");
  }
  async function submit() {
    if (!kind || busy || !inventory) return;
    const problem = validateMovement(row, kind, quantity, reference);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    if (!review) {
      setReview(true);
      return;
    }
    setBusy(true);
    try {
      const { error } = await withReleaseSchema(supabase).rpc("record_field_fulfillment", {
        p_item: row.item_id,
        p_revision: f?.revision ?? 0,
        p_kind: kind,
        p_quantity: quantity,
        p_reference: reference.trim(),
        p_review: row.source_review,
      });
      if (error) {
        setError(
          error.code === "P0001"
            ? error.message
            : "Save not confirmed. Recheck the history before retrying.",
        );
        return;
      }
      setKind(null);
      toast.success("Saved to the project’s supplier history.");
      await qc.invalidateQueries({ queryKey: ["field-supply"] });
    } catch {
      setError("Save not confirmed. Recheck the history before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-3 space-y-2">
      {row.mapping_changed && (
        <p className="font-medium text-amber-800 dark:text-amber-300">
          Catalog changed. Original request shown. Review the supplier before any further order.
        </p>
      )}
      {f && (
        <>
          <dl className="grid grid-cols-2 gap-3 py-2">
            {(
              [
                ["Requested", f.requested],
                ["Ordered", f.ordered],
                ["Due on site", f.awaiting_delivery],
                ["Net delivered", f.net_received],
                ["Returned", f.returned],
                ["Credit due", f.awaiting_credit],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">
                  {value} {unit}
                </dd>
              </div>
            ))}
          </dl>
          <details>
            <summary className="cursor-pointer text-xs">
              Recent activity · {f.recent.length} of {f.revision}
            </summary>
            {f.recent.map((e) => (
              <div className="border-t py-2 text-xs" key={e.revision}>
                {records[e.kind]} {e.quantity} {unit} · {e.reference}
                <br />
                <time dateTime={e.recorded_at}>{new Date(e.recorded_at).toLocaleString()}</time>
              </div>
            ))}
          </details>
        </>
      )}
      {inventory && (
        <div className="flex flex-wrap gap-2">
          {(Object.keys(steps) as EventKind[]).map((k) => (
            <Button
              variant="outline"
              className="min-h-10 max-w-full whitespace-normal"
              key={k}
              onClick={() => begin(k)}
            >
              {eventLabels[k]}
            </Button>
          ))}
        </div>
      )}
      <Dialog
        open={!!kind}
        onOpenChange={(v) => {
          if (!v && !busy) setKind(null);
        }}
      >
        {kind && (
          <DialogContent className="max-h-[90dvh] overflow-y-auto w-[calc(100%-1rem)] rounded-xl text-sm [overflow-wrap:anywhere] [&>*]:min-w-0">
            <DialogTitle className="border-l-4 border-accent pl-3 text-left">
              {review ? "Review entry" : eventLabels[kind]}
            </DialogTitle>
            <DialogDescription className="text-left">
              {row.vendor} · {row.sku} · {row.material}
            </DialogDescription>
            <p>{help[kind]}</p>
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              {review ? (
                <div className="rounded-lg bg-muted p-3">
                  <strong>
                    {records[kind]} · {quantity} {unit}
                  </strong>
                  <p>
                    {refs[kind]} · {reference}
                  </p>
                </div>
              ) : (
                <>
                  <label>
                    Quantity in {unit}
                    <Input
                      required
                      inputMode="decimal"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                    />
                    <span className="text-xs text-muted-foreground">
                      Maximum {steps[kind]} {unit}
                    </span>
                  </label>
                  <label>
                    {refs[kind]}
                    <Input
                      required
                      maxLength={100}
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                    />
                  </label>
                </>
              )}
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
              <div className="flex gap-2">
                {review && (
                  <Button
                    type="button"
                    disabled={busy}
                    variant="outline"
                    onClick={() => {
                      setReview(false);
                      setError("");
                    }}
                  >
                    Back
                  </Button>
                )}
                <Button className="flex-1" type="submit" disabled={busy}>
                  {busy ? "Saving…" : review ? "Save entry" : "Review entry"}
                </Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
