import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { proposalLogoUrl } from "@/lib/estimating/proposal";
import { OsButton, OsInput, OsTextarea } from "./os-form";
import { OsCard, OsSectionTitle } from "./os-ui";

const fields = [
  { key: "company_name", label: "Company name" },
  { key: "license_number", label: "License number" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email", type: "email" },
  { key: "website", label: "Website" },
  { key: "address", label: "Business address" },
  { key: "logo_url", label: "Proposal logo URL (HTTPS or site asset path)" },
  { key: "validity_days", label: "Proposal validity (days)", type: "number" },
  { key: "payment_terms", label: "Payment terms", type: "textarea" },
  { key: "terms", label: "Terms and conditions", type: "textarea" },
];
export function ProposalBrandingSettings() {
  const query = useQuery({
    queryKey: ["os-proposal-branding"],
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const result = await supabase
        .from("company_settings")
        .select("setting_value")
        .eq("setting_key", "document_branding")
        .maybeSingle();
      if (result.error) throw result.error;
      return (result.data?.setting_value ?? {}) as Record<string, unknown>;
    },
  });
  return (
    <OsCard className="lg:col-span-2">
      <OsSectionTitle>Proposal branding</OsSectionTitle>
      <p className="mb-5 text-sm text-muted-foreground">
        These details are captured when a new version is approved. Previously approved versions keep
        their saved branding.
      </p>
      {query.error ? (
        <div role="alert">
          <p className="text-sm text-destructive">Unable to load proposal settings.</p>
          <OsButton variant="ghost" onClick={() => query.refetch()}>
            Try again
          </OsButton>
        </div>
      ) : query.isPending ? (
        <p role="status">Loading settings…</p>
      ) : (
        <BrandingForm initial={query.data} />
      )}
    </OsCard>
  );
}
function BrandingForm({ initial }: { initial: Record<string, unknown> }) {
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const [form, setForm] = useState(() =>
    Object.fromEntries(
      fields.map((field) => [
        field.key,
        String(
          initial[field.key] ??
            (field.key === "validity_days"
              ? 30
              : field.key === "company_name"
                ? "DPG Outdoor Living"
                : ""),
        ),
      ]),
    ),
  );
  const save = useMutation({
    mutationFn: async () => {
      if (!session?.roles.includes("owner_admin"))
        throw new Error("Only an owner or admin can save these settings.");
      if (!form["company_name"]?.trim()) throw new Error("Enter a company name.");
      if (form["logo_url"]?.trim() && !proposalLogoUrl(form["logo_url"]))
        throw new Error("Use an HTTPS logo URL or a site asset path beginning with /.");
      const days = Number(form["validity_days"]);
      if (!Number.isInteger(days) || days < 1)
        throw new Error("Validity must be a positive whole number of days.");
      const branding = {
        ...initial,
        ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])),
        validity_days: days,
      };
      const result = await supabase
        .from("company_settings")
        .upsert(
          {
            setting_key: "document_branding",
            setting_value: branding as never,
            updated_by: session.userId,
          },
          { onConflict: "setting_key" },
        )
        .select("id")
        .single();
      if (result.error) throw result.error;
    },
    onSuccess: () => {
      toast.success("Proposal branding saved");
      client.invalidateQueries({ queryKey: ["os-proposal-branding"] });
      client.invalidateQueries({ queryKey: ["estimating-catalog"] });
    },
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <fieldset disabled={save.isPending} className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.key} className={field.type === "textarea" ? "sm:col-span-2" : ""}>
            {field.type === "textarea" ? (
              <OsTextarea
                label={field.label}
                value={form[field.key]}
                onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
              />
            ) : (
              <OsInput
                label={field.label}
                type={field.type ?? "text"}
                required={["company_name", "validity_days"].includes(field.key)}
                min={field.type === "number" ? 1 : undefined}
                value={form[field.key]}
                onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
              />
            )}
          </div>
        ))}
      </fieldset>
      <p className="mt-3 text-xs text-muted-foreground">
        Leave the logo blank to use the DPG logo. Use a permanent image URL to keep old proposals
        consistent.
      </p>
      {save.error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {save.error.message}
        </p>
      ) : null}
      <OsButton className="mt-5" disabled={save.isPending} type="submit">
        {save.isPending ? "Saving…" : "Save proposal branding"}
      </OsButton>
    </form>
  );
}
