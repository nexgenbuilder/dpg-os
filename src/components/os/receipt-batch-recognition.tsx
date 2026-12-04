import {useEffect,useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {useServerFn} from "@tanstack/react-start";
import {supabase} from "@/integrations/supabase/client";
import type {Database} from "@/integrations/supabase/types";
import {recognizeSavedReceiptFn} from "@/lib/receipts/receipt-intake.functions";
import {canSelectRecognition,validateRecognitionSelection,processRecognitionBatch,MAX_RECOGNITION_BATCH} from "@/lib/receipts/receipt-recognition-policy";
import {OsButton} from "./os-form";
type Row=Database["public"]["Views"]["expense_receipt_draft_queue"]["Row"];
type Status="processing"|"ready"|"needs_review"|"not_saved"|"failed";
const labels:Record<Status,string>={processing:"Recognizing",ready:"Extracted · review required",needs_review:"Extracted · check warnings or totals",not_saved:"Draft changed or save unverified · refresh",failed:"Attempt not confirmed · check queue before retry"};
export function ReceiptBatchRecognition({userId,rows,currentId,pdfEnabled,disabled,onBusy,onResume}:{userId:string;rows:Row[];currentId:string;pdfEnabled:boolean;disabled:boolean;onBusy:(v:boolean)=>void;onResume:(id:string)=>void}){
 const qc=useQueryClient(),recognize=useServerFn(recognizeSavedReceiptFn);
 const release=useQuery({queryKey:["receipt-batch-recognition-release",userId],retry:false,queryFn:async()=>{const r=await supabase.from("receipt_batch_recognition_release").select("enabled").eq("singleton",true).single();if(r.error)throw r.error;return r.data.enabled;}});
 const [selected,setSelected]=useState<string[]>([]),[statuses,setStatuses]=useState<Record<string,Status>>({}),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[stopping,setStopping]=useState(false),[notice,setNotice]=useState("");
 const running=useRef(false),stop=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
 const eligible=rows.filter(r=>canSelectRecognition(r,currentId)&&(r.source_mime!=="application/pdf"||pdfEnabled));
 const selectedRows=eligible.filter(r=>selected.includes(r.id));
 const change=(ids:string[])=>{setSelected(ids);setConfirmed(false);};
 async function run(){
  if(running.current||disabled||release.data!==true||release.isFetching||!confirmed||selectedRows.length!==selected.length)return;
  try{validateRecognitionSelection(selected);}catch(e){setNotice(e instanceof Error?e.message:"Invalid selection.");return;}
  if(!window.confirm("Authorize up to "+selectedRows.length+" recognition attempts? AI provider usage may incur charges. No expenses will be posted."))return;
  running.current=true;stop.current=false;setBusy(true);setStopping(false);onBusy(true);setConfirmed(false);setNotice("");
  try{
   await processRecognitionBatch(selectedRows,async row=>{
    const {data}=await supabase.auth.getSession();
    if(data.session?.user.id!==userId||stop.current||!mounted.current)throw Error("Sign in again or restart selection.");
    return recognize({data:{id:row.id,revision:row.revision},headers:{Authorization:"Bearer "+data.session.access_token}});
   },(row,event)=>{
    if(!mounted.current)return;
    setStatuses(old=>({...old,[row.id]:event.status==="completed"?event.result.status:event.status}));
   },()=>stop.current||!mounted.current);
  }finally{
   running.current=false;void qc.invalidateQueries({queryKey:["receipt-draft-queue",userId]});
   if(mounted.current){setBusy(false);onBusy(false);setStopping(false);setSelected([]);setNotice("Run ended. Refresh and review each result; no expense was posted.");}
  }
 }
 return <section className="space-y-3 rounded border p-3"><h3 className="font-medium">Batch receipt recognition</h3>
 <p className="text-sm text-muted-foreground">Select up to ten retained, untouched drafts. Extracted data remains editable and unposted. The server limits batch reservations to 20 per employee per UTC day and three per draft, with a three-minute retry delay. These are attempt limits, not a dollar cap.</p>
 {release.data!==true?<p className="text-sm">Batch recognition is disabled pending provider and reporting acceptance.</p>:<>
 <div className="flex flex-wrap gap-2"><OsButton variant="ghost" disabled={disabled||busy||!eligible.length} onClick={()=>change(eligible.slice(0,MAX_RECOGNITION_BATCH).map(r=>r.id))}>Select up to 10</OsButton><OsButton variant="ghost" disabled={disabled||busy} onClick={()=>change([])}>Clear</OsButton></div>
 {!eligible.length&&<p className="text-sm">No retained blank drafts available. Finish edited drafts individually.</p>}
 {rows.filter(r=>eligible.some(e=>e.id===r.id)||statuses[r.id]).map(row=><div key={row.id} className="flex flex-wrap items-center gap-2 border-b pb-2"><label className="flex min-w-0 flex-1 items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(row.id)} disabled={disabled||busy||!eligible.some(e=>e.id===row.id)||!selected.includes(row.id)&&selected.length>=MAX_RECOGNITION_BATCH} onChange={e=>change(e.target.checked?[...selected,row.id]:selected.filter(id=>id!==row.id))}/><span>{row.id.slice(0,8)} · {row.source_mime} · {Math.ceil(row.source_size/1024)} KB{statuses[row.id]&&<span className="block text-xs">{labels[statuses[row.id]!]}</span>}</span></label><OsButton variant="ghost" disabled={disabled||busy} onClick={()=>onResume(row.id)}>Open draft</OsButton></div>)}
 <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={disabled||busy||!selectedRows.length||selectedRows.length!==selected.length} onChange={e=>setConfirmed(e.target.checked)}/>I authorize AI extraction for these selected receipts and understand that usage may incur charges.</label>
 <div className="flex gap-2"><OsButton disabled={disabled||busy||release.isFetching||!confirmed||!selectedRows.length||selectedRows.length!==selected.length} onClick={()=>void run()}>Recognize {selectedRows.length} receipt(s)</OsButton>{busy&&<OsButton variant="ghost" disabled={stopping} onClick={()=>{stop.current=true;setStopping(true);}}>Stop after current receipt</OsButton>}</div></>}
 {notice&&<p role="status">{notice}</p>}<p className="text-xs text-muted-foreground">No automatic retry. Closing the page stops subsequent requests, not an in-flight provider request. Failed or uncertain attempts may still consume usage. Verify saved data before retrying.</p></section>;
}
