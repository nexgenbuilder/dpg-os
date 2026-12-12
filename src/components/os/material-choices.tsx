import { Fulfillment } from "./field-fulfillment";
import { useState } from "react";
import { useOsSession } from "@/lib/os-session";
import { withReleaseSchema } from "@/lib/release-schema";
import { loadSupply, supplyText } from "@/lib/field-supply";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import {
  choices,
  supplierSummary,
  choiceInstructions,
  parseChoices,
  priceCents,
  extendedPrice,
  type Choice,
} from "@/lib/material-choices";

type Item = Tables<"material_list_items">;
type List = Tables<"material_lists">;
const dollars = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value / 100);
const empty = () => ({ label: "", supplier: "", sku: "", price: "", source: "" });
const editable = (o: Choice) => ({
  ...o,
  price: o.client_cents === undefined ? "" : (o.client_cents / 100).toFixed(2),
  source: o.source ?? "",
});
export function MaterialChoices({ item, list, write }: { item: Item; list: List; write: boolean }) {
  const qc = useQueryClient();
  const saved = choices.safeParse(item.alternatives).data ?? [];
  const unlocked = write && !list.client_signed_at && !list.client_signed_by;
  const draft = unlocked && list.stage === "draft";
  const walkthrough = unlocked && list.stage === "ready_for_walkthrough";
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [rows, setRows] = useState(() => (saved.length ? saved.map(editable) : [empty(), empty()]));
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<Choice[] | null>(null);
  const [pick, setPick] = useState(item.selected_option);
  const [revision, setRevision] = useState(item.choice_revision);
  if (item.choice_revision == null || (!draft && !saved.length)) return null;
  const options = preview ?? saved;
  function review() {
    try {
      const checked = parseChoices(
        rows.map(({ label, supplier, sku, source, price }) => ({
          label,
          supplier,
          sku,
          ...(price ? { client_cents: priceCents(price) } : {}),
          ...(source.trim() ? { source } : {}),
        })),
      );
      setPreview(checked);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function save() {
    if (busy || (!draft && !walkthrough)) return;
    setBusy(true);
    setError("");
    try {
      const update = draft
        ? { alternatives: JSON.parse(JSON.stringify(preview)), selected_option: null }
        : { selected_option: pick };
      await supabase
        .from("material_list_items")
        .update(update)
        .eq("id", item.id)
        .eq("material_list_id", list.id)
        .eq("choice_revision", revision)
        .select("id")
        .single()
        .throwOnError();
      await qc.invalidateQueries({ queryKey: ["field-lists"] });
      setOpen(false);
      toast.success(
        draft
          ? "Options saved for the walkthrough."
          : "Choice recorded. Client sign-off is separate.",
      );
    } catch {
      setError("Save not confirmed. Check your access and reopen the latest list before retrying.");
      void qc.invalidateQueries({ queryKey: ["field-lists"] });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (next) {
          setRows(saved.length ? saved.map(editable) : [empty(), empty()]);
          setRaw("");
          setPreview(null);
          setError("");
          setPick(item.selected_option);
          setRevision(item.choice_revision);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" type="button" className="mt-2 h-10 text-xs">
          {draft
            ? saved.length
              ? "Edit options"
              : "Add options"
            : walkthrough && !item.selected_option
              ? "Choose finish"
              : "Compare options"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] rounded-xl overflow-y-auto sm:max-w-xl [&>*]:min-w-0">
        <DialogTitle className="text-left border-l-4 border-accent pl-3">
          {draft && !preview ? "Material options" : "Compare finishes"}
        </DialogTitle>
        <DialogDescription className="text-left break-words">
          {list.title} · {item.name} · {item.quantity} {item.unit}
        </DialogDescription>
        {draft && !preview ? (
          <>
            <details className="text-sm">
              <summary className="cursor-pointer">Import an agent draft</summary>
              <p className="my-2 text-muted-foreground select-all">{choiceInstructions}</p>
              <Textarea
                aria-label="Option array"
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                className="mt-2"
                onClick={() => {
                  try {
                    setRows(parseChoices(JSON.parse(raw)).map(editable));
                    setError("");
                    setRaw("");
                  } catch (e) {
                    setError(
                      e instanceof SyntaxError
                        ? "Paste a JSON array of material options."
                        : (e as Error).message,
                    );
                  }
                }}
              >
                Replace form with draft
              </Button>
            </details>
            {rows.map((row, index) => (
              <fieldset
                key={index}
                className="grid grid-cols-2 gap-2 p-3 border rounded-lg text-sm"
              >
                <legend className="font-semibold px-1">Option {index + 1}</legend>
                {(["label", "supplier", "sku", "price", "source"] as const).map((k) => (
                  <label className={k === "label" ? "col-span-2" : ""} key={k}>
                    {
                      {
                        label: "Finish and size",
                        supplier: "Supplier",
                        sku: "SKU",
                        price: "Client USD / " + item.unit,
                        source: "Price reference",
                      }[k]
                    }
                    <Input
                      value={row[k]}
                      onChange={(e) =>
                        setRows(
                          rows.map((r, i) => (i === index ? { ...r, [k]: e.target.value } : r)),
                        )
                      }
                      maxLength={120}
                      placeholder={k === "price" ? "Optional" : ""}
                    />
                  </label>
                ))}
                {rows.length > 2 && (
                  <button
                    type="button"
                    className="text-left text-muted-foreground"
                    onClick={() => setRows(rows.filter((_, i) => i !== index))}
                  >
                    Remove option
                  </button>
                )}
              </fieldset>
            ))}
            <div className="flex flex-wrap justify-between gap-2">
              <Button
                variant="outline"
                disabled={rows.length >= 10}
                onClick={() => setRows([...rows, empty()])}
              >
                Add option
              </Button>
              <Button onClick={review}>Review options</Button>
            </div>
          </>
        ) : (
          <>
            {options.map((o, i) => {
              const amount = extendedPrice(item.quantity, o.client_cents);
              return (
                <label
                  key={i}
                  className={
                    "flex items-start gap-3 border rounded-lg p-4 text-sm [overflow-wrap:anywhere] " +
                    (pick === i + 1 ? "border-accent bg-muted/50 " : "") +
                    (walkthrough ? "cursor-pointer" : "")
                  }
                >
                  {walkthrough && (
                    <input
                      type="radio"
                      className="mt-1"
                      name="choice"
                      checked={pick === i + 1}
                      onChange={() => setPick(i + 1)}
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <strong>{o.label}</strong>
                    {pick === i + 1 && !walkthrough ? " · Selected" : ""}
                    <span className="block text-muted-foreground">
                      {o.supplier} · {o.sku}
                    </span>
                    <span className="block mt-2">
                      {amount === null || o.client_cents === undefined
                        ? "Price pending"
                        : dollars(amount) +
                          " · " +
                          dollars(o.client_cents) +
                          " / " +
                          item.unit +
                          " · " +
                          o.source}
                    </span>
                  </span>
                </label>
              );
            })}
            {draft && (
              <>
                <p className="text-sm">
                  Saving replaces this line’s supplier and specification with the options above. Any
                  prior choice will be cleared.
                </p>
                <div className="flex justify-between">
                  <Button variant="outline" disabled={busy} onClick={() => setPreview(null)}>
                    Back
                  </Button>
                  <Button disabled={busy} onClick={save}>
                    Save options
                  </Button>
                </div>
              </>
            )}
            {walkthrough && (
              <Button disabled={!pick || pick === item.selected_option || busy} onClick={save}>
                Record client choice
              </Button>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-destructive text-sm break-words">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function SupplierHandoff({
  items,
  listId,
  write,
}: {
  items: Item[];
  listId: string;
  write: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { data: session } = useOsSession();
  const query = useQuery({
    queryKey: ["field-supply", session?.userId, listId, items.map((i) => i.id)],
    enabled: open && write && !!session?.userId,
    retry: false,
    queryFn: async () =>
      loadSupply(
        listId,
        items.map((i) => i.id),
        async (offset) => {
          const { data, error } = await withReleaseSchema(supabase).rpc("field_supply_plan", {
            p_list: listId,
            p_offset: offset,
          });
          if (error) throw error;
          return data;
        },
      ),
  });
  const plan = write && !query.isError && !query.isFetching ? query.data : undefined;
  const groups = supplierSummary(items, (item) => plan?.get(item.id)?.vendor);
  const pending = plan
    ? [...plan.values()].filter((row) => !("purchase_quantity" in row) || row.mapping_changed)
        .length
    : 0;
  return (
    <details
      className="border rounded-lg p-3 text-sm"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">Supplier handoff</summary>
      <p className="text-muted-foreground my-2">
        Signed quantities before waste. Check inventory and prior orders before purchasing.
      </p>
      {write && (
        <div className="flex flex-wrap gap-2 items-center justify-between my-3">
          <span role="status">
            {query.isFetching
              ? "Checking catalog…"
              : query.isError
                ? "Catalog check unavailable. Verify each line manually."
                : plan
                  ? plan.size - pending + " matched · " + pending + " to review"
                  : "Waiting for catalog check"}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Recheck
          </Button>
        </div>
      )}
      {groups.map(({ supplier, rows: lines }) => (
        <section key={supplier} className="pt-3 border-t">
          <strong>{supplier}</strong>
          {lines.map((item) => {
            const row = plan?.get(item.id);
            return (
              <div key={item.id} className="my-2 space-y-1">
                <p>
                  {item.quantity} {item.unit} · {item.name}
                  {item.spec && " · " + item.spec}
                  {row?.vendor && item.vendor_name !== row.vendor && (
                    <span className="block text-xs text-muted-foreground">
                      Listed as {item.vendor_name}
                    </span>
                  )}
                </p>
                {row && (
                  <div
                    className={
                      "rounded-md border-l-2 p-2 " +
                      ("purchase_quantity" in row
                        ? "bg-muted/60 border-emerald-600"
                        : "bg-muted/40 border-amber-500")
                    }
                  >
                    <p className="font-medium">{supplyText(row)}</p>
                    {"purchase_quantity" in row && (
                      <details className="mt-1 text-xs text-muted-foreground">
                        <summary className="cursor-pointer">Reviewed mapping</summary>
                        <p>
                          {row.vendor} · {row.sku} · {row.material}
                        </p>
                        <p>Review {row.source_review}</p>
                      </details>
                    )}
                    {"purchase_quantity" in row && <Fulfillment row={row} />}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </details>
  );
}
