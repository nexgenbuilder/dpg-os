import { MaterialChoices } from "./material-choices";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { parseLines, checkBatch, materialInstructions, type Line } from "@/lib/field-materials";

type Item = Tables<"material_list_items">;
export function Materials({
  items,
  list,
  write = false,
}: {
  items: (Item | Line)[];
  list?: Tables<"material_lists">;
  write?: boolean;
}) {
  return (
    <ul className="divide-y text-sm">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3 py-3 justify-between [overflow-wrap:anywhere]">
          <div className="min-w-0">
            <strong>{it.name}</strong>
            <p className="text-muted-foreground">
              {[it.spec, it.vendor_name, it.notes].filter(Boolean).join(" · ")}
            </p>
            {list && "material_list_id" in it && (
              <MaterialChoices item={it} list={list} write={write} />
            )}
          </div>
          <span className="font-medium tabular-nums max-w-[40%]">
            {it.quantity} {it.unit}
          </span>
        </li>
      ))}
    </ul>
  );
}
export function FieldMaterialEntry({
  list,
  items,
  project,
}: {
  list: Tables<"material_lists">;
  items: Item[];
  project: string;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false),
    [agent, setAgent] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<(Line & { id: string })[]>([]);
  function review(form: HTMLFormElement) {
    setError("");
    const data = Object.fromEntries(new FormData(form));
    try {
      const lines = parseLines(
        agent
          ? String(data["raw"])
          : JSON.stringify([{ ...data, quantity: Number(data["quantity"]) }]),
      );
      checkBatch(
        lines,
        items.map(({ name, unit, quantity, spec, notes, vendor_name }) => ({
          name,
          unit,
          quantity,
          spec: spec ?? "",
          notes: notes ?? "",
          vendor_name: vendor_name ?? "",
        })),
      );
      setPreview(lines.map((l) => ({ ...l, id: crypto.randomUUID() })));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const current = await supabase
        .from("material_lists")
        .select("stage,project_id,client_signed_at")
        .eq("id", list.id)
        .single()
        .throwOnError();
      if (
        current.data.client_signed_at ||
        current.data.stage !== "draft" ||
        current.data.project_id !== list.project_id
      )
        throw Error("This list changed. Refresh before adding materials.");
      const start = Math.max(-1, ...items.map((i) => i.sort_order)) + 1;
      await supabase
        .from("material_list_items")
        .insert(
          preview.map((l, i) => ({
            ...l,
            notes: l.notes || null,
            spec: l.spec || null,
            vendor_name: l.vendor_name || null,
            material_list_id: list.id,
            sort_order: start + i,
          })),
        )
        .throwOnError();
      await qc.invalidateQueries({ queryKey: ["field-lists"] });
      setOpen(false);
      setPreview([]);
      toast.success("Materials saved to the draft.");
    } catch {
      setError("Could not confirm the save. Refresh and check the draft before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!busy) {
          setOpen(v);
          setError("");
          setPreview([]);
          setAgent(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" className="min-h-10 rounded-lg" variant="outline">
          Add materials
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto w-[calc(100%-1rem)] rounded-xl [&>*]:min-w-0">
        <DialogTitle className="border-l-4 border-accent pl-3 text-left">
          {preview.length ? "Review materials" : "Add materials"}
        </DialogTitle>
        <DialogDescription className="break-words">
          {project} · {list.title}
        </DialogDescription>
        <form
          hidden={!!preview.length}
          onSubmit={(ev) => {
            ev.preventDefault();
            review(ev.currentTarget);
          }}
        >
          <div className="flex gap-2 mb-4">
            {["Enter item", "Agent draft"].map((text, i) => (
              <Button
                type="button"
                key={text}
                aria-pressed={agent === !!i}
                variant={agent === !!i ? "default" : "outline"}
                onClick={() => {
                  setAgent(!!i);
                  setError("");
                }}
              >
                {text}
              </Button>
            ))}
          </div>
          <fieldset disabled={agent} hidden={agent}>
            <div className="grid gap-3 text-sm">
              <label>
                Material
                <Input name="name" required placeholder="Travertine pavers" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  Quantity
                  <Input
                    name="quantity"
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    required
                  />
                </label>
                <label>
                  Unit
                  <Input name="unit" placeholder="sq ft" required />
                </label>
              </div>
              <details>
                <summary className="cursor-pointer">Specifications, supplier and notes</summary>
                <label>
                  Specification or SKU
                  <Input name="spec" />
                </label>
                <label>
                  Supplier
                  <Input name="vendor_name" />
                </label>
                <label>
                  Work area or notes
                  <Input name="notes" />
                </label>
              </details>
            </div>
          </fieldset>
          <fieldset disabled={!agent} hidden={!agent} className="min-w-0 text-sm">
            <label>
              Paste the array from your agent
              <Textarea
                name="raw"
                rows={6}
                required
                className="font-mono text-sm"
                placeholder='[{"name":"Pavers","quantity":600,"unit":"sq ft"}]'
              />
            </label>
            <details className="mt-3">
              <summary className="cursor-pointer">Instructions to share with your agent</summary>
              <p className="mt-2 select-all">{materialInstructions}</p>
            </details>
          </fieldset>
          <Button className="mt-5 w-full">Review materials</Button>
        </form>
        {!!preview.length && (
          <>
            <Materials items={preview} />
            <p className="text-sm text-muted-foreground">
              Check quantities and units. Saving updates this draft only.
            </p>
            <div className="flex justify-between [&>button]:min-h-11 [&>button]:rounded-lg">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setPreview([]);
                  setError("");
                }}
              >
                Back
              </Button>
              <Button disabled={busy} onClick={save}>
                Save {preview.length} {preview.length === 1 ? "item" : "items"}
              </Button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive break-words">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
