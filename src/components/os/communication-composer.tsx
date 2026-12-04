import { useMutation, useQueryClient } from "@tanstack/react-query";
import {prepareCorrespondence} from "@/lib/correspondence-data";
import {validateDraft,CORRESPONDENCE_PURPOSES,type CorrespondencePurpose,type DraftFields} from "@/lib/correspondence";
import {RECORD_TYPES,type RecordType} from "@/lib/communication-intelligence";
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
    "We would be happy to review the revised proposal and updated scope with you. Please let us know if you would like to discuss any item.",
  "Proposal follow-up":
    "I wanted to follow up on the proposal and make sure every part of the scope is clear. I am available to review the details and answer any questions.",
  "Appointment confirmation":
    "We look forward to reviewing the property, project priorities, and next steps with you. Please confirm the appointment details with our team.",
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
  const [template, setTemplate] = useState<TemplateName>("General customer introduction");
  const [to, setTo] = useState(context.recipient ?? "");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(
    context.relatedLabel
      ? `Regarding ${context.relatedLabel}`
      : "Your DPG Outdoor Living project",
  );
  const [body, setBody] = useState<string>(MESSAGE_TEMPLATES[template]);
  const [review,setReview]=useState<{id:string;fields:DraftFields;key:string}|null>(null);
  const [reviewError,setReviewError]=useState("");
  const [savedId,setSavedId]=useState<string|null>(null);
  const [purpose,setPurpose]=useState<CorrespondencePurpose>("general_response");
  const [deadline,setDeadline]=useState("");
  const [followId,setFollowId]=useState<string|null>(null);
  const linkedKey=JSON.stringify([context.relatedType,context.relatedId,context.contactId]);
  const fields={to,cc,subject,body};
  let normalized:DraftFields|null=null;
  try{normalized=validateDraft(fields);}catch{/* Show validation on explicit review. */}
  const reviewing=!!review&&!!normalized&&review.key===linkedKey&&JSON.stringify(review.fields)===JSON.stringify(normalized);
  useEffect(()=>{setTo(context.recipient??"");setReview(null);setSavedId(null);setFollowId(null);},[context.recipient,linkedKey]);
  const prepared=useMutation({mutationFn:async()=>{
    if(!context.relatedId||!RECORD_TYPES.includes(context.relatedType as RecordType))throw Error("Select a contact, lead, opportunity or project for contextual preparation.");
    return prepareCorrespondence(supabase,context.relatedType as RecordType,context.relatedId,purpose);
  },onSuccess:r=>{setSubject(r.subject);setBody(r.body);setReview(null);setReviewError("");}});
  const saveDraft=useMutation({
    mutationFn:async()=>{
      if(!session?.userId||!reviewing||!review||!context.relatedType||!context.relatedId)throw Error("Review the exact recipients, message and linked record again.");
      const r=await supabase.rpc("save_reviewed_communication_draft",{_id:review.id,_type:context.relatedType,_record_id:context.relatedId,_contact_id:context.contactId??null,_to:review.fields.to,_cc:review.fields.cc||null,_subject:review.fields.subject,_body:review.fields.body});
      if(r.error||r.data!==review.id)throw Error(r.error?.message??"Draft save could not be confirmed. Retry the unchanged reviewed draft.");
      return r.data;
    },
    onSuccess:id=>{setSavedId(id);void client.invalidateQueries({queryKey:["os-communications"]});},
  });
  const followUp=useMutation({
    mutationFn:async()=>{
      if(!savedId||!session?.userId||!context.relatedId||!context.relatedType)throw Error("Save the reviewed draft before creating a follow-up.");
      const due=new Date(deadline);if(!Number.isFinite(due.getTime())||due.getTime()<=Date.now())throw Error("Choose a future deadline.");
      const id=followId??crypto.randomUUID();setFollowId(id);
      const actor=await supabase.auth.getUser();
      if(actor.error||actor.data.user?.id!==session.userId)throw Error("Sign in again.");
      const profile=await supabase.from("profiles").select("is_active").eq("id",session.userId).maybeSingle();
      if(profile.error||profile.data?.is_active!==true)throw Error("Active employee profile required.");
      const r=await supabase.from("tasks").insert({id,title:"Review unsent draft: "+(context.relatedLabel??"customer"),description:"Review saved unsent communication draft "+savedId+". Confirm whether delivery is appropriate; no email was sent.",task_type:"FOLLOW_UP",priority:"MEDIUM",assigned_to:session.userId,created_by:session.userId,due_at:due.toISOString(),related_type:context.relatedType,related_id:context.relatedId,related_label:context.relatedLabel??null,status:"OPEN"});
      if(r.error)throw Error(r.error.code==="23505"?"A task with this ID already exists. Review Tasks before creating another.":r.error.message);
    },
    onSuccess:()=>{void client.invalidateQueries({queryKey:["os-tasks"]});void client.invalidateQueries({queryKey:["os-my-work"]});void client.invalidateQueries({queryKey:["os-communications"]});},
  });
  const busy=prepared.isPending||saveDraft.isPending||followUp.isPending;
  const locked=busy||!!savedId;
  const beginReview=()=>{
    setReviewError("");
    try{
      if(!context.relatedType||!context.relatedId)throw Error("Select a linked customer or record.");
      const v=validateDraft(fields);
      setReview(old=>old&&old.key===linkedKey&&JSON.stringify(old.fields)===JSON.stringify(v)?old:{id:crypto.randomUUID(),fields:v,key:linkedKey});
    }catch(e){setReviewError(e instanceof Error?e.message:"Review invalid.");}
  };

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

      {context.relatedId&&RECORD_TYPES.includes(context.relatedType as RecordType)&&<div className="space-y-3 rounded-lg border p-3">
        <OsSelect label="Prepare correspondence" disabled={locked} value={purpose} onChange={e=>{setPurpose(e.target.value as CorrespondencePurpose);prepared.reset();}}>
          {CORRESPONDENCE_PURPOSES.map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
        </OsSelect>
        <OsButton variant="ghost" disabled={locked} onClick={()=>prepared.mutate()}>{prepared.isPending?"Reviewing context…":"Load context and draft starter"}</OsButton>
        {prepared.error&&<p role="alert" className="text-sm text-destructive">{prepared.error.message}</p>}
        {prepared.data&&<details className="text-sm"><summary className="cursor-pointer font-medium">Internal evidence and review checklist</summary>
          <p className="mt-2 text-xs text-muted-foreground">For employee review only. Do not copy internal information into the customer email automatically.</p>
          {Object.entries(prepared.data.recordFacts).map(([k,v])=><p key={k} className="break-words text-xs">{k.replaceAll("_"," ")}: {v===null?"Not recorded":String(v)}</p>)}
          {prepared.data.recordedCorrespondence.map(r=><div key={r.id} className="mt-2 rounded border p-2"><p className="text-xs font-medium">{r.subject??r.kind} · {r.direction} · {r.occurredAt}</p><p className="whitespace-pre-wrap break-words text-xs">{r.body??"No body recorded"}</p>{r.bodyTruncated&&<p className="text-xs">Excerpt only</p>}</div>)}
          {prepared.data.historyTruncated&&<p className="text-xs">History detail is limited.</p>}{prepared.data.conflictingLinks>0&&<p className="text-xs">Conflicting contact links excluded.</p>}
          {prepared.data.checks.map(v=><p key={v} className="mt-2 text-xs">• {v}</p>)}
        </details>}
      </div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <OsInput
          label="To"
          disabled={locked}
          type="email"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          placeholder="customer@example.com"
        />
        <OsInput
          label="CC (optional)"
          disabled={locked}
          type="email"
          value={cc}
          onChange={(event) => setCc(event.target.value)}
        />
        <OsInput
          label="Employee preparing draft (not a configured sender)"
          value={session?.email ?? "Sender identity not configured"}
          disabled
        />
        <OsSelect
          label="Message template"
          disabled={locked}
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
          disabled={locked}
        value={subject}
        onChange={(event) => setSubject(event.target.value)}
      />
      <OsTextarea
        label="Message"
          disabled={locked}
        rows={9}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />

      {reviewing && review ? (
        <div className="rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-4">
          <p className="text-xs font-semibold uppercase text-muted-foreground">
            Review before logging
          </p>
          <p className="mt-2 text-sm text-foreground">
            To: {review.fields.to}
            {review.fields.cc ? ` · CC: ${review.fields.cc}` : ""}
          </p>
          <p className="mt-1 font-medium text-foreground">{review.fields.subject}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{review.fields.body}</p>
        </div>
      ) : null}

      {reviewError&&<p role="alert" className="text-sm text-destructive">{reviewError}</p>}
      {review&&!reviewing&&!savedId&&<p className="text-sm text-muted-foreground">Draft changed. Review the updated version before saving.</p>}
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

      {savedId?<div className="space-y-3 rounded-lg border p-3">
        <p className="text-sm">Saved reviewed draft. No email sent. To revise it, open a new composer and create another reviewed draft.</p>
        <OsInput label="Follow-up deadline (your device's local time)" type="datetime-local" value={deadline} disabled={followUp.isPending||followUp.isSuccess} onChange={e=>setDeadline(e.target.value)}/>
        <OsButton variant="ghost" disabled={!deadline||followUp.isPending||followUp.isSuccess} onClick={()=>followUp.mutate()}>{followUp.isPending?"Creating…":"Confirm self-assigned follow-up task"}</OsButton>
      </div>:<div className="flex flex-wrap gap-2">
        <OsButton variant="ghost" disabled={busy} onClick={beginReview}>Review exact draft</OsButton>
        <OsButton disabled={!reviewing||busy} onClick={()=>saveDraft.mutate()}>{saveDraft.isPending?"Saving…":"Save reviewed draft (unsent)"}</OsButton>
        <OsButton disabled title="No email provider connected"><Send className="size-4"/>Send email</OsButton>
      </div>}

    </OsCard>
  );
}
