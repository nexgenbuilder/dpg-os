import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Mail, Send, X } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { OsButton, OsInput, OsSelect, OsTextarea } from "./os-form";
import { OsCard, OsPill, OsSectionTitle } from "./os-ui";

export const MESSAGE_TEMPLATES = {
  "Initial proposal delivery":
    "Thank you for the opportunity to prepare this proposal. Please review the scope, options, allowances, and terms. I would be glad to walk through every section with you.",
  "Revised proposal":
    "Attached is the revised proposal reflecting our latest discussion. Please review the updated scope and selections, and let me know if you would like to discuss any item.",
  "Proposal follow-up":
    "I wanted to follow up on the proposal and make sure every part of the scope is clear. I am available to review the details and answer any questions.",
  "Appointment confirmation":
    "This confirms our upcoming appointment. We look forward to reviewing the property, project priorities, and next steps with you.",
  "Project progress update":
    "Here is the latest update on your project. Please let us know if you have any questions about the current phase or upcoming work.",
  "Payment reminder":
    "This is a courteous reminder regarding the current payment milestone. Please contact us if you need another copy of the invoice or have any questions.",
  "General customer introduction":
    "Thank you for contacting DPG Outdoor Living. We look forward to learning more about your property and the outdoor environment you would like to create.",
} as const;

type TemplateName = keyof typeof MESSAGE_TEMPLATES;

export type ComposerContext = {
  contactId?: string | null;
  recipient?: string | null;
  recipientName?: string | null;
  relatedType?: string | null;
  relatedId?: string | null;
  relatedLabel?: string | null;
  proposalVersion?: number;
  proposalStatus?: string;
};

export function CommunicationComposer({
  context,
  onClose,
}: {
  context: ComposerContext;
  onClose?: () => void;
}) {
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const [template, setTemplate] = useState<TemplateName>("Initial proposal delivery");
  const [to, setTo] = useState(context.recipient ?? "");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(
    context.relatedLabel
      ? `Proposal for ${context.relatedLabel}`
      : "Your DPG Outdoor Living proposal",
  );
  const [body, setBody] = useState<string>(MESSAGE_TEMPLATES[template]);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => setTo(context.recipient ?? ""), [context.recipient]);

  const saveDraft = useMutation({
    mutationFn: async () => {
      if (!subject.trim() && !body.trim())
        throw new Error("Add a subject or message before saving.");
      const { error } = await supabase.from("communications").insert({
        comm_type: "EMAIL",
        direction: "OUTBOUND",
        subject: subject.trim() || null,
        body: body.trim() || null,
        status: "DRAFT_LOGGED",
        contact_id: context.contactId ?? null,
        related_type: context.relatedType ?? null,
        related_id: context.relatedId ?? null,
        related_label: context.relatedLabel ?? null,
        actor_id: session?.userId ?? null,
        occurred_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["os-communications"] });
      setReviewing(false);
    },
  });

  const followUp = useMutation({
    mutationFn: async () => {
      const due = new Date();
      due.setDate(due.getDate() + 3);
      const { error } = await supabase.from("tasks").insert({
        title: `Follow up: ${context.relatedLabel ?? context.recipientName ?? "customer"}`,
        description: "Follow up on the prepared customer communication.",
        task_type: "FOLLOW_UP",
        priority: "MEDIUM",
        assigned_to: session?.userId ?? null,
        created_by: session?.userId ?? null,
        due_at: due.toISOString(),
        related_type: context.relatedType ?? null,
        related_id: context.relatedId ?? null,
        related_label: context.relatedLabel ?? null,
      });
      if (error) throw error;
    },
  });

  return (
    <OsCard className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <OsSectionTitle>
            <span className="inline-flex items-center gap-2">
              <Mail className="size-4 text-accent" />
              Prepare customer email
            </span>
          </OsSectionTitle>
          <p className="text-sm text-muted-foreground">
            Review and log the draft now. Sending becomes available after an email provider is
            connected.
          </p>
        </div>
        {onClose ? (
          <OsButton
            variant="ghost"
            aria-label="Close composer"
            title="Close composer"
            onClick={onClose}
          >
            <X className="size-4" />
          </OsButton>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <OsPill label="Email provider not connected" tone="warn" />
        {context.proposalVersion ? (
          <OsPill label={`Proposal v${context.proposalVersion}`} tone="accent" />
        ) : null}
        {context.proposalStatus ? <OsPill label={context.proposalStatus} /> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <OsInput
          label="To"
          type="email"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          placeholder="customer@example.com"
        />
        <OsInput
          label="CC (optional)"
          type="email"
          value={cc}
          onChange={(event) => setCc(event.target.value)}
        />
        <OsInput
          label="Sender"
          value={session?.email ?? "Sender identity not configured"}
          disabled
        />
        <OsSelect
          label="Message template"
          value={template}
          onChange={(event) => {
            const next = event.target.value as TemplateName;
            setTemplate(next);
            setBody(MESSAGE_TEMPLATES[next]);
          }}
        >
          {Object.keys(MESSAGE_TEMPLATES).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </OsSelect>
      </div>
      <OsInput
        label="Subject"
        value={subject}
        onChange={(event) => setSubject(event.target.value)}
      />
      <OsTextarea
        label="Message"
        rows={9}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />

      {reviewing ? (
        <div className="rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-4">
          <p className="text-xs font-semibold uppercase text-muted-foreground">
            Review before logging
          </p>
          <p className="mt-2 text-sm text-foreground">
            To: {to || "No recipient available"}
            {cc ? ` · CC: ${cc}` : ""}
          </p>
          <p className="mt-1 font-medium text-foreground">{subject || "No subject"}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{body}</p>
        </div>
      ) : null}

      {saveDraft.error || followUp.error ? (
        <p role="alert" className="text-sm text-destructive">
          {saveDraft.error?.message ?? followUp.error?.message}
        </p>
      ) : null}
      {saveDraft.isSuccess ? (
        <p role="status" className="text-sm text-accent">
          Draft logged to communication history. It was not sent.
        </p>
      ) : null}
      {followUp.isSuccess ? (
        <p role="status" className="text-sm text-accent">
          Follow-up task created.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <OsButton variant="ghost" onClick={() => setReviewing((value) => !value)}>
          {reviewing ? "Continue editing" : "Review draft"}
        </OsButton>
        <OsButton disabled={!reviewing || saveDraft.isPending} onClick={() => saveDraft.mutate()}>
          {saveDraft.isPending ? "Saving…" : "Log reviewed draft"}
        </OsButton>
        <OsButton variant="ghost" disabled={followUp.isPending} onClick={() => followUp.mutate()}>
          Create follow-up task
        </OsButton>
        <OsButton disabled title="Connect an email provider before sending">
          <Send className="size-4" />
          Send email
        </OsButton>
      </div>
    </OsCard>
  );
}
