import { OsTable } from "@/components/os/os-form";
import { OsActions, OsActionLink } from "@/components/os/os-actions";
import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  labelize,
  OsCard,
  OsEmpty,
  OsMetric,
  OsPageHeader,
  OsPill,
  relativeDays,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/contacts/")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Contacts — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: ContactsPage,
});

function useContacts() {
  return useQuery({
    queryKey: ["os-contacts"],
    queryFn: async () => {
      const [contacts, companies, profiles] = await Promise.all([
        supabase
          .from("contacts")
          .select(
            "id, first_name, last_name, email, phone, company_id, role_title, contact_type, city, owner_id, last_interaction_at, next_interaction_at",
          )
          .order("last_name"),
        supabase.from("companies").select("id, name"),
        supabase.from("profiles").select("id, full_name"),
      ]);
      const companyNames = new Map((companies.data ?? []).map((c) => [c.id, c.name]));
      const owners = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
      return (contacts.data ?? []).map((c) => ({
        ...c,
        companyName: c.company_id ? (companyNames.get(c.company_id) ?? null) : null,
        ownerName: c.owner_id ? (owners.get(c.owner_id) ?? null) : null,
      }));
    },
  });
}

function ContactsPage() {
  const { data: contacts = [], isLoading } = useContacts();
  const [query, setQuery] = useState("");

  const visible = contacts.filter((c) =>
    `${c.first_name} ${c.last_name} ${c.companyName ?? ""} ${c.city ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  return (
    <>
      <OsPageHeader
        eyebrow="CRM"
        title="Contacts"
        subtitle="Every person DPG works with, in one place."
        actions={<OsEditRecordButton table="contacts" />}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <OsMetric label="Total contacts" value={String(contacts.length)} accent />
        <OsMetric
          label="Homeowners"
          value={String(
            contacts.filter((c) => c.contact_type === "CUSTOMER" || c.contact_type === "HOMEOWNER")
              .length,
          )}
        />
        <OsMetric
          label="Partner contacts"
          value={String(contacts.filter((c) => c.company_id).length)}
        />
      </div>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search name, company or city…"
        className="mb-4 h-10 w-full max-w-md rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none focus:border-accent"
      />

      <OsCard className="overflow-x-auto p-0">
        <OsTable
          head={["Name", "Company", "Type", "Phone", "Owner", "Last interaction", "Actions"]}
        >
          {visible.map((c) => (
            <tr
              key={c.id}
              className="border-b border-[var(--os-border)]/60 hover:bg-[var(--os-surface)]"
            >
              <td className="px-4 py-3">
                <Link
                  to="/os/contacts/$id"
                  params={{ id: c.id }}
                  className="font-medium text-foreground hover:text-accent"
                >
                  {c.first_name} {c.last_name}
                </Link>
                <p className="text-xs text-muted-foreground">{c.role_title ?? c.city ?? "—"}</p>
              </td>
              <td className="px-4 py-3 text-muted-foreground">{c.companyName ?? "—"}</td>
              <td className="px-4 py-3">
                <OsPill label={labelize(c.contact_type)} />
              </td>
              <td className="px-4 py-3 text-muted-foreground">{c.phone ?? "—"}</td>
              <td className="px-4 py-3 text-muted-foreground">{c.ownerName ?? "—"}</td>
              <td className="px-4 py-3 text-xs text-muted-foreground">
                {relativeDays(c.last_interaction_at)}
              </td>
              <td className="os-actions-cell">
                <OsActions>
                  <OsActionLink to="/os/contacts/$id" params={{ id: c.id }}>
                    Open contact
                  </OsActionLink>
                  <OsEditRecordButton table="contacts" id={c.id} label="Edit" />
                </OsActions>
              </td>
            </tr>
          ))}
        </OsTable>
        {isLoading ? <OsEmpty message="Loading contacts…" /> : null}
        {!isLoading && visible.length === 0 ? (
          <OsEmpty message="No contacts match that search." />
        ) : null}
      </OsCard>
    </>
  );
}
