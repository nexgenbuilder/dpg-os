import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import type {Json} from "@/integrations/supabase/types";
import {readCompleteRows} from "@/lib/agent-core/complete-rows";
import {expenseEvidence,linkedExpenseTotals,compareExpenseEvidence} from "@/lib/workforce-period-evidence";
import {OsSectionTitle,OsMetric} from "./os-ui";
import {OsButton,OsTextarea,OsSelect,OsTable} from "./os-form";
type Props={userId:string;start:string;end:string;today:string;snapshot:Json;canClose:boolean;estimateCents:number;refresh:()=>void};
const money=(c:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(c/100);
export function WorkforcePeriodClose({userId,start,end,today,snapshot,canClose,estimateCents,refresh}:Props){
 const qc=useQueryClient();
 const [review,setReview]=useState(false),[note,setNote]=useState(""),[expenseId,setExpenseId]=useState(""),[linkNote,setLinkNote]=useState(""),[attest,setAttest]=useState(false);
 const closes=useQuery({queryKey:["workforce-closes",userId,start,end],queryFn:()=>readCompleteRows((from,to)=>supabase.from("workforce_period_closes").select("id,period_start,period_end,closed_at,closed_by,review_note",{count:"exact"}).lte("period_start",end).gte("period_end",start).order("id").range(from,to))});
 const closed=closes.data?.find(p=>p.period_start===start&&p.period_end===end);
 const links=useQuery({queryKey:["workforce-expense-links",userId,closed?.id],enabled:!!closed,queryFn:()=>readCompleteRows((from,to)=>supabase.from("workforce_period_expense_links").select("*",{count:"exact"}).eq("period_id",closed!.id).order("id").range(from,to))});
 const expenses=useQuery({queryKey:["workforce-expense-evidence",userId,closed?.id,today],enabled:!!closed,queryFn:()=>readCompleteRows((from,to)=>supabase.from("expenses").select("id,vendor,category,amount,expense_date,project_id",{count:"exact"}).gte("expense_date",start).lte("expense_date",today).order("expense_date",{ascending:false}).order("id").range(from,to))});
 const close=useMutation({mutationFn:async()=>{
  if(snapshot===null||!canClose||!review||!note.trim()||!closes.data||closes.data.length||closes.isFetching)throw Error("Review an ended, unclosed period before closing.");
  const r=await supabase.from("workforce_period_closes").insert({period_start:start,period_end:end,reviewed_days:snapshot,review_note:note.trim()}).select("id").single();
  if(r.error)throw r.error;
 },onSuccess:()=>{setReview(false);setNote("");void qc.invalidateQueries({queryKey:["workforce-closes"]});refresh();}});
 const selected=expenses.data?.find(e=>e.id===expenseId);
 const link=useMutation({mutationFn:async()=>{
  if(!closed||!selected||!attest||!linkNote.trim()||!links.data||links.isFetching||expenses.isFetching)throw Error("Review the expense and its payment evidence first.");
  const r=await supabase.from("workforce_period_expense_links").insert({period_id:closed.id,expense_id:selected.id,reviewed_expense:expenseEvidence(selected) as unknown as NonNullable<Json>,note:linkNote.trim()}).select("id").single();
  if(r.error)throw r.error;
 },onSuccess:()=>{setExpenseId("");setLinkNote("");setAttest(false);void qc.invalidateQueries({queryKey:["workforce-expense-links"]});}});
 if(closes.error)return <p role="alert">Period close status unavailable. No closing or linking allowed.</p>;
 if(!closes.data)return <p>Checking period status…</p>;
 if(!closed)return <div className="space-y-3 rounded border p-3"><OsSectionTitle>Close reviewed timekeeping</OsSectionTitle>{closes.data.length?<p>This range overlaps an existing closed period. Choose its exact dates.</p>:<><p className="text-sm">Closing freezes every recorded workday in this range, including canceled days, and blocks late additions. Verify missing work and exceptions before proceeding. No reopening or payroll payment is available in this version.</p><label className="flex gap-2 text-sm"><input type="checkbox" checked={review} disabled={!canClose||close.isPending} onChange={e=>setReview(e.target.checked)}/>I reviewed all employee hours, project assignments and any missing work; I understand closure is final in this version.</label><OsTextarea label="Review note" value={note} maxLength={500} onChange={e=>setNote(e.target.value)} disabled={close.isPending}/><OsButton disabled={!canClose||!review||!note.trim()||close.isPending||closes.isFetching} onClick={()=>{if(window.confirm("Permanently close this recorded timekeeping period? No reopening is available yet."))close.mutate();}}>Close reviewed period</OsButton>{close.error&&<p role="alert">{close.error.message}</p>}</>}</div>;
 const ready=!!links.data&&!links.error&&!!expenses.data&&!expenses.error;
 const totals=ready?linkedExpenseTotals(links.data!,expenses.data!):null;
 return <div className="space-y-3 rounded border p-3"><OsSectionTitle>Closed timekeeping & expense evidence</OsSectionTitle><p className="text-sm">Closed {new Date(closed.closed_at).toLocaleString()} · reviewer {closed.closed_by}</p><p className="text-sm">{closed.review_note}</p>
 {totals&&<div className="grid gap-2 sm:grid-cols-3"><OsMetric label="Straight-time estimate" value={money(estimateCents)}/><OsMetric label="Matching linked expenses" value={money(totals.matchedCents)}/><OsMetric label="Links requiring review" value={String(totals.needsReview)}/></div>}
 <p className="text-xs text-muted-foreground">Recorded expenses are not proof of payment. Linked amounts may include payroll fees, deductions or other costs and are not equivalent to estimated wages. Linking does not post new expenses, allocate them to projects, or mark anyone paid. Links are permanent in this version.</p>
 {!ready?<p role="status">{links.error||expenses.error?"Expense evidence unavailable; no reconciliation totals shown.":"Loading linked evidence…"}</p>:<>
 <OsTable head={["Expense","Reviewed amount","Current evidence","Review note"]}>{links.data!.map(l=>{const e=expenses.data!.find(e=>e.id===l.expense_id);const r=l.reviewed_expense as {vendor?:string;amount?:number};return <tr key={l.id}><td>{r.vendor??l.expense_id}</td><td>{typeof r.amount==="number"?money(Math.round(r.amount*100)):"Unknown"}</td><td>{e&&e.amount>0?compareExpenseEvidence(l.reviewed_expense,e):"unavailable"}</td><td>{l.note}</td></tr>;})}</OsTable>
 <OsSelect label="Existing expense to link" value={expenseId} disabled={link.isPending} onChange={e=>{setExpenseId(e.target.value);setAttest(false);}}><option value="">Select an expense</option>{expenses.data!.filter(e=>e.amount>0&&!links.data!.some(l=>l.expense_id===e.id)).map(e=><option key={e.id} value={e.id}>{e.expense_date} · {e.vendor} · {e.category} · {money(Math.round(e.amount*100))}</option>)}</OsSelect>
 <OsTextarea label="Payroll evidence / reference (no bank or sensitive identifiers)" value={linkNote} maxLength={500} disabled={link.isPending} onChange={e=>{setLinkNote(e.target.value);setAttest(false);}}/>
 <label className="flex gap-2 text-sm"><input type="checkbox" checked={attest} disabled={link.isPending||!selected} onChange={e=>setAttest(e.target.checked)}/>I independently reviewed this expense as related to this closed period; it is not being counted again as a new expense.</label>
 <OsButton disabled={!selected||!attest||!linkNote.trim()||link.isPending||links.isFetching||expenses.isFetching} onClick={()=>{if(window.confirm("Permanently link this existing expense to this period?"))link.mutate();}}>Link reviewed expense</OsButton>{link.error&&<p role="alert">{link.error.message}</p>}
 </>}</div>;
}
