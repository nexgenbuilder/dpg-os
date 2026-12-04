import {useState} from "react";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {validateAllocations,currentDaySummary,type CurrentDay} from "@/lib/workforce-allocations";
import {readCompleteRows} from "@/lib/agent-core/complete-rows";
import {OsButton,OsDialog,OsInput,OsSelect,OsTextarea} from "./os-form";
import type {Json} from "@/integrations/supabase/types";
type Props={day:CurrentDay;employee:string;projects:{id:string;name:string;project_code:string}[];today:string;onClose:()=>void};
type Draft={project_id:string;scheduled:string;actual:string};
export function WorkforceDayEditor({day,employee,projects,today,onClose}:Props){
 const summary=currentDaySummary(day),qc=useQueryClient();
 const [rows,setRows]=useState<Draft[]>(()=>summary.allocations.map(a=>({project_id:a.project_id??"company",scheduled:String(a.scheduled_minutes),actual:String(a.actual_minutes??a.scheduled_minutes)})));
 const [confirmed,setConfirmed]=useState(summary.actual_minutes!==null&&!summary.cancelled),[reason,setReason]=useState("");
 const original=useQuery({queryKey:["workforce-original",day.id],queryFn:async()=>{
  const r=await supabase.from("workforce_days").select("*").eq("id",day.id).single();if(r.error||!r.data)throw Error("Original record unavailable.");return r.data;
 }});
 const history=useQuery({queryKey:["workforce-history",day.id],queryFn:()=>readCompleteRows((from,to)=>supabase.from("workforce_day_revisions").select("*",{count:"exact"}).eq("day_id",day.id).order("revision",{ascending:false}).order("id").range(from,to))});
 const save=useMutation({mutationFn:async()=>{
  if(!reason.trim()||reason.trim().length>500)throw Error("Record a reason for the revision.");
  if(summary.actual_minutes!==null&&!summary.cancelled&&(!confirmed||!rows.length))throw Error("Confirmed time must be corrected explicitly.");
  if(confirmed&&day.work_date>today)throw Error("Future work cannot be confirmed.");
  const minutes=(s:string)=>{if(!/^\d{1,4}$/.test(s))throw Error("Enter whole minutes.");return Number(s);};
  const allocations=validateAllocations(rows.map(r=>({project_id:r.project_id==="company"?null:r.project_id,scheduled_minutes:minutes(r.scheduled),actual_minutes:confirmed?minutes(r.actual):null})));
  const result=await supabase.from("workforce_day_revisions").insert({day_id:day.id,revision:day.revision+1,expected_original_actual_minutes:day.original_actual_minutes,allocations:allocations as unknown as NonNullable<Json>,reason:reason.trim()}).select("id").single();
  if(result.error)throw result.error;if(!result.data)throw Error("Unable to verify saved revision.");
 },onSuccess:()=>{for(const k of ["workforce-days","workforce-week","workforce-project-cost","workforce-history","workforce-pay-period"])void qc.invalidateQueries({queryKey:[k]});onClose();}});
 const change=(i:number,key:keyof Draft,value:string)=>setRows(r=>r.map((a,j)=>i===j?{...a,[key]:value}:a));
 const locked=summary.actual_minutes!==null&&!summary.cancelled;
 return <OsDialog title={"Review workday · "+employee} onClose={()=>{if(!save.isPending)onClose();}}>
 <p className="mb-3 text-sm text-muted-foreground">{day.work_date} · Revision {day.revision}. Original wage and burden are retained. All allocations replace the current day together; prior records remain available.</p>
 <label className="mb-3 flex gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={locked||save.isPending||day.work_date>today} onChange={e=>setConfirmed(e.target.checked)}/>Confirm actual minutes for every allocation</label>
 <div className="space-y-3">{rows.map((r,i)=><div className="grid gap-2 rounded border p-3 sm:grid-cols-2" key={i}><OsSelect label="Project" value={r.project_id} disabled={save.isPending} onChange={e=>change(i,"project_id",e.target.value)}><option value="company">Company / overhead</option>{projects.map(p=><option key={p.id} value={p.id}>{p.project_code} · {p.name}</option>)}</OsSelect><OsInput label="Scheduled minutes" inputMode="numeric" value={r.scheduled} disabled={save.isPending} onChange={e=>change(i,"scheduled",e.target.value)}/>{confirmed&&<OsInput label="Actual minutes" inputMode="numeric" value={r.actual} disabled={save.isPending} onChange={e=>change(i,"actual",e.target.value)}/>}<OsButton variant="ghost" disabled={save.isPending||locked&&rows.length===1} onClick={()=>setRows(old=>old.filter((_,j)=>j!==i))}>Remove allocation</OsButton></div>)}</div>
 <div className="my-3 flex flex-wrap gap-2"><OsButton variant="ghost" disabled={save.isPending||rows.length>=20} onClick={()=>setRows(r=>[...r,{project_id:"company",scheduled:"60",actual:"60"}])}>Add project</OsButton><OsButton variant="danger" disabled={locked||save.isPending} onClick={()=>{setConfirmed(false);setRows([]);}}>Cancel workday</OsButton></div>
 {!rows.length&&<p className="text-sm">Saving an empty allocation list cancels this unconfirmed workday. Use Add project to reopen it.</p>}
 <OsTextarea label="Reason for change (required)" value={reason} maxLength={500} disabled={save.isPending} onChange={e=>setReason(e.target.value)}/>
 {save.error&&<p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
 <div className="my-3 flex gap-2"><OsButton disabled={save.isPending||!reason.trim()} onClick={()=>{if(window.confirm("Save this complete workday revision?"))save.mutate();}}>Save revision</OsButton><OsButton variant="ghost" disabled={save.isPending} onClick={onClose}>Close</OsButton></div>
 <details><summary className="cursor-pointer text-sm font-medium">Original record and revision history</summary>{original.error?<p>Original record unavailable.</p>:original.data?<div className="my-2 rounded border p-2 text-xs"><p>Original assignment · {original.data.project_id?projects.find(p=>p.id===original.data.project_id)?.name??original.data.project_id:"Company"}</p><p>{original.data.scheduled_minutes} minutes planned / {original.data.actual_minutes??"pending"} actual</p><p>Created {new Date(original.data.created_at).toLocaleString()} · {original.data.created_by}</p>{original.data.confirmed_at&&<p>Confirmed {new Date(original.data.confirmed_at).toLocaleString()} · {original.data.confirmed_by}</p>}</div>:<p>Loading original record…</p>}{history.error?<p>History unavailable.</p>:history.isLoading?<p>Loading history…</p>:<div className="space-y-2">{history.data?.map(r=><div key={r.id} className="rounded border p-2 text-xs"><p>Revision {r.revision} · {new Date(r.created_at).toLocaleString()}</p><p>Recorded by {r.created_by}</p><p>{r.reason}</p>{validateAllocations(r.allocations).map((a,i)=><p key={i}>{a.project_id?projects.find(p=>p.id===a.project_id)?.name??a.project_id:"Company"}: {a.scheduled_minutes} min planned / {a.actual_minutes??"pending"} actual</p>)}</div>)}</div>}</details>
 </OsDialog>;
}
