import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/lib/release-client";
import type {Json} from "@/integrations/supabase/types";
import {loadExpenseProjects} from "@/lib/expense-attribution";
import {allocateReceipt,type LineAssignment} from "@/lib/receipts/receipt-allocation";
import type {ReceiptDraft} from "@/lib/receipts/receipt-review";
import {readCompleteRows} from "@/lib/agent-core/complete-rows";
import {OsButton,OsSelect,OsTable,OsTextarea} from "./os-form";
import {money} from "./os-ui";
type Props={expenseId:string;userId:string;receipt:ReceiptDraft};
export function ReceiptAllocationPlan({expenseId,userId,receipt}:Props){
 const qc=useQueryClient();
 const [selection,setSelection]=useState<string[]|null>(null),[note,setNote]=useState(""),[confirmed,setConfirmed]=useState(false),[bulk,setBulk]=useState("");
 const [expected,setExpected]=useState<{revision:number;project:string|null}|null>(null);
 const projects=useQuery({queryKey:["expense-projects",userId],queryFn:()=>loadExpenseProjects(supabase)});
 const expense=useQuery({queryKey:["receipt-plan-expense",userId,expenseId],queryFn:async()=>{const r=await supabase.from("expenses").select("id,project_id").eq("id",expenseId).single();if(r.error)throw r.error;return r.data;}});
 const plans=useQuery({queryKey:["receipt-allocation-plans",userId,expenseId],queryFn:()=>readCompleteRows((from,to)=>supabase.from("expense_receipt_allocation_plans").select("*",{count:"exact"}).eq("expense_id",expenseId).order("revision",{ascending:false}).order("id").range(from,to))});
 const publications=useQuery({queryKey:["receipt-publications",userId,expenseId],queryFn:()=>readCompleteRows((from,to)=>supabase.from("expense_allocation_publications").select("*",{count:"exact"}).eq("expense_id",expenseId).order("revision",{ascending:false}).order("id").range(from,to))});
 const release=useQuery({queryKey:["receipt-allocation-release",userId],queryFn:async()=>{const r=await supabase.from("receipt_allocation_release").select("enabled").eq("singleton",true).single();if(r.error)throw r.error;return r.data.enabled;}});
 const latest=plans.data?.[0],published=publications.data?.[0];
 const publish=useMutation({mutationFn:async(planId:string)=>{
  if(release.data!==true||!latest||latest.id!==planId||!expense.data||latest.expected_project_id!==expense.data.project_id||!publications.data||published&&published.revision>=latest.revision||plans.isFetching||expense.isFetching||publications.isFetching||release.isFetching)throw Error("Review the latest plan and current release status before publishing.");
  const r=await supabase.from("expense_allocation_publications").insert({expense_id:expenseId,plan_id:planId}).select("id").single();
  if(r.error||!r.data)throw Error(r.error?.message??"Unable to verify publication.");
 },onSuccess:()=>{for(const key of ["receipt-publications","receipt-allocation-plans","os-financials","os-financial-record","os-project","os-projects","os-reports","os-command-center","os-accounting-workspace","receipt-plan-expense","construction-planning","workforce-expense-evidence"])void qc.invalidateQueries({queryKey:[key]});}});
 const projectName=(id:string|null)=>id?projects.data?.find(p=>p.id===id)?.name??id:"Company / overhead";
 const options=<><option value="">Choose project</option><option value="company">Company / overhead</option>{projects.data?.map(p=><option key={p.id} value={p.id}>{p.project_code} · {p.name}</option>)}</>;
 const assignments=selection?.map((p,line)=>({line,project_id:p==="company"?null:p}));
 let preview:ReturnType<typeof allocateReceipt>|null=null,issue="";
 if(assignments){try{if(selection?.some(p=>!p))throw Error("Assign every line.");preview=allocateReceipt(receipt,assignments);}catch(e){issue=e instanceof Error?e.message:"Allocation unavailable.";}}
 const stale=!!expected&&!!expense.data&&(expected.revision!==(latest?.revision??0)||expected.project!==expense.data.project_id);
 const save=useMutation({mutationFn:async()=>{
  const availableProjects=projects.data;
  if(!expected||stale||!preview||!confirmed||!note.trim()||!assignments||!availableProjects||assignments.some(a=>a.project_id!==null&&!availableProjects.some(p=>p.id===a.project_id)))throw Error("Review current allocation selections first.");
  const r=await supabase.from("expense_receipt_allocation_plans").insert({expense_id:expenseId,revision:expected.revision+1,expected_project_id:expected.project,assignments:assignments as unknown as NonNullable<Json>,note:note.trim()}).select("id").single();if(r.error)throw r.error;
 },onSuccess:()=>{setSelection(null);setExpected(null);setNote("");setConfirmed(false);void qc.invalidateQueries({queryKey:["receipt-allocation-plans",userId,expenseId]});}});
 if(projects.error||plans.error||expense.error||publications.error||release.error)return <p role="alert">Allocation planning unavailable. Verify migration 0056 and access.</p>;
 if(!projects.data||!plans.data||!expense.data||!publications.data||release.data===undefined)return <p>Loading allocation plans…</p>;
 const start=()=>{if(!expense.data)return;setExpected({revision:latest?.revision??0,project:expense.data.project_id});setSelection(latest?receipt.items.map((_,i)=>{const a=(latest.assignments as unknown as LineAssignment[]).find(a=>a.line===i);return a?a.project_id??"company":"";}):receipt.items.map(()=>""));setConfirmed(false);setNote("");save.reset();};
 const saved=latest?allocateReceipt(receipt,latest.assignments as unknown as LineAssignment[]):null;
 return <div className="space-y-3 rounded border p-3"><h3 className="font-medium">Receipt project allocation plan</h3>
 <p className="text-sm text-muted-foreground">{published?"Published allocation revision "+published.revision+" determines current project cost reporting.":"Current expense attribution: "+projectName(expense.data.project_id)+"."} Saving a plan alone does not change costs. Publication replaces attribution without creating another expense or changing inventory.</p>
 {published&&<div className="rounded border p-2"><p className="text-sm font-medium">Effective published allocation</p><OsTable head={["Project","Effective cost"]}>{(published.project_totals as unknown as {project_id:string|null;total_cents:number}[]).map(p=><tr key={p.project_id??"company"}><td>{projectName(p.project_id)}</td><td>{money(p.total_cents/100)}</td></tr>)}</OsTable><p className="text-xs">Published {new Date(published.created_at).toLocaleString()} · {published.created_by}</p></div>}
 {release.data!==true&&<p className="rounded border p-2 text-sm">Publication disabled pending financial reporting acceptance. You can still review and save allocation plans.</p>}
 {latest&&saved&&<div className="space-y-2"><p className="text-sm">Latest reviewed plan · revision {latest.revision} · {latest.note}</p>{latest.expected_project_id!==expense.data.project_id&&<p role="alert">Original expense attribution changed since review. Review a new plan.</p>}<OsTable head={["Proposed project","Allocated total"]}>{saved.projects.map(p=><tr key={p.project_id??"company"}><td>{projectName(p.project_id)}</td><td>{money(p.totalCents/100)}</td></tr>)}</OsTable></div>}
 {!selection&&latest&&saved&&(!published||published.revision<latest.revision)&&<div className="space-y-2"><OsButton disabled={release.data!==true||publish.isPending||plans.isFetching||expense.isFetching||publications.isFetching||release.isFetching||latest.expected_project_id!==expense.data.project_id} onClick={()=>{if(window.confirm("Publish reviewed allocation revision "+latest.revision+"? This changes project cost attribution but not the original expense amount."))publish.mutate(latest.id);}}>Publish reviewed allocation</OsButton>{publish.error&&<p role="alert">{publish.error.message}</p>}</div>}
 {!selection?<OsButton variant="ghost" disabled={publish.isPending||plans.isFetching||expense.isFetching} onClick={start}>{latest?"Revise allocation plan":"Create allocation plan"}</OsButton>:<>
 <div className="flex flex-wrap items-end gap-2"><OsSelect label="Assign all lines to" value={bulk} onChange={e=>setBulk(e.target.value)}>{options}</OsSelect><OsButton variant="ghost" disabled={!bulk||save.isPending} onClick={()=>{setSelection(receipt.items.map(()=>bulk));setConfirmed(false);}}>Apply to all</OsButton></div>
 <div className="overflow-x-auto"><OsTable head={["Purchase line","Printed amount","Project","Tax","Discount","Other charges","Proposed total"]}>{receipt.items.map((item,i)=>{const line=preview?.lines[i];return <tr key={i}><td>{item.description}</td><td>{item.lineTotal===null?"—":money(Number(item.lineTotal))}</td><td><OsSelect aria-label={"Project for line "+(i+1)} value={selection[i]??""} disabled={save.isPending} onChange={e=>{setSelection(s=>s?.map((p,j)=>i===j?e.target.value:p)??null);setConfirmed(false);}}>{options}</OsSelect></td><td>{line?money(line.taxCents/100):"—"}</td><td>{line?money(line.discountCents/100):"—"}</td><td>{line?money(line.otherCents/100):"—"}</td><td>{line?money(line.totalCents/100):"—"}</td></tr>;})}</OsTable></div>
 {preview&&<><OsTable head={["Project","Proposed total"]}>{preview.projects.map(p=><tr key={p.project_id??"company"}><td>{projectName(p.project_id)}</td><td>{money(p.totalCents/100)}</td></tr>)}</OsTable><p className="text-sm font-medium">Reconciled receipt total: {money(preview.totalCents/100)}</p></>}
 {issue&&<p role="alert" className="text-sm">{issue}</p>}{stale&&<p role="alert">Expense or plan changed. Cancel and start a fresh review.</p>}
 <p className="text-xs text-muted-foreground">Shared tax, discount and other charges are prorated over positive printed purchase amounts; return lines keep their own signed values. This is a planning convention, not proof of item-specific tax.</p>
 <OsTextarea label="Review reason" value={note} maxLength={500} disabled={save.isPending} onChange={e=>{setNote(e.target.value);setConfirmed(false);}}/>
 <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={save.isPending||!preview||stale} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed all project assignments and shared charges. This saves a plan, not a posted expense adjustment.</label>
 <div className="flex gap-2"><OsButton disabled={!preview||!confirmed||!note.trim()||stale||save.isPending||plans.isFetching||expense.isFetching} onClick={()=>save.mutate()}>Save reviewed plan</OsButton><OsButton variant="ghost" disabled={save.isPending} onClick={()=>{setSelection(null);setExpected(null);}}>Cancel</OsButton></div>{save.error&&<p role="alert">{save.error.message}</p>}
 </>}
 {!!publications.data.length&&<details><summary className="cursor-pointer text-sm">Publication history</summary>{publications.data.map(p=><div key={p.id} className="mt-2 rounded border p-2 text-xs"><p>Revision {p.revision} · {new Date(p.created_at).toLocaleString()} · {p.created_by}</p>{(p.project_totals as unknown as {project_id:string|null;total_cents:number}[]).map(a=><p key={a.project_id??"company"}>{projectName(a.project_id)}: {money(a.total_cents/100)}</p>)}</div>)}</details>}
 {!!plans.data.length&&<details><summary className="cursor-pointer text-sm">Review history</summary>{plans.data.map(p=><div key={p.id} className="mt-2 rounded border p-2 text-xs"><p>Revision {p.revision} · {new Date(p.created_at).toLocaleString()} · {p.created_by}</p><p>{p.note}</p>{allocateReceipt(receipt,p.assignments as unknown as LineAssignment[]).projects.map(a=><p key={a.project_id??"company"}>{projectName(a.project_id)}: {money(a.totalCents/100)}</p>)}</div>)}</details>}
 </div>;
}
