import {useEffect,useRef,useState} from "react";
import {useServerFn} from "@tanstack/react-start";
import {useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {queueReceiptOriginalFn} from "@/lib/receipts/receipt-post.functions";
import {fingerprintReceipt} from "@/lib/receipts/receipt-draft-source";
import {runReceiptBatch,validateBatchSelection,type BatchStatus,type BatchResult} from "@/lib/receipts/receipt-batch";
import {OsButton,OsInput} from "./os-form";
type Item={id:string;file:File;status:"pending"|"uploading"|"failed"|BatchStatus;message?:string|undefined;draftId?:string|undefined};
const statusText:Record<Item["status"],string>={pending:"Ready to upload",uploading:"Saving original",failed:"Retry needed",queued:"Saved for review",needs_original:"Draft saved · original needs retry",existing_draft:"Existing draft found",already_posted:"Already posted"};
async function encode(file:File):Promise<string>{return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error("Unable to read document."));reader.onload=()=>{const data=String(reader.result).split(",")[1];if(data)resolve(data);else reject(Error("Empty document."));};reader.readAsDataURL(file);});}
export function ReceiptBatchUpload({userId,pdfEnabled,disabled,onBusy,onResume}:{userId:string;pdfEnabled:boolean;disabled:boolean;onBusy:(value:boolean)=>void;onResume:(id:string)=>void}){
 const queue=useServerFn(queueReceiptOriginalFn),qc=useQueryClient();
 const [items,setItems]=useState<Item[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[stopping,setStopping]=useState(false);
 const running=useRef(false),stop=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
 const pending=items.filter(i=>i.status==="pending"||i.status==="failed"||i.status==="needs_original");
 function choose(files:File[]){
  if(running.current)return;
  try{
   validateBatchSelection(files);
   if(items.length&&!window.confirm("Replace this local upload list? Saved drafts remain in your review queue."))return;
   setItems(files.map(file=>({id:crypto.randomUUID(),file,status:"pending"})));setNotice("");
  }catch(e){setNotice(e instanceof Error?e.message:"Invalid selection.");}
 }
 async function run(selected:Item[]){
  if(disabled||running.current||!selected.length)return;
  running.current=true;stop.current=false;setStopping(false);setBusy(true);onBusy(true);setNotice("");
  try{
   await runReceiptBatch(selected,async item=>{
    const source=await fingerprintReceipt(item.file);
    if(source.mime==="application/pdf"&&!pdfEnabled)throw Error("PDF disabled.");
    const {data}=await supabase.auth.getSession();
    if(data.session?.user.id!==userId)throw Error("Sign in again.");
    const base64=await encode(item.file);
    if(!mounted.current||stop.current)throw Error("Upload stopped.");
    const result=await queue({data:{id:item.id,mime:source.mime,base64},headers:{Authorization:"Bearer "+data.session.access_token}});
    return result as BatchResult;
   },(item,event)=>{
    if(!mounted.current)return;
    setItems(old=>old.map(x=>x.id!==item.id?x:event.status==="completed"?{...x,status:event.result.status,draftId:event.result.draftId,message:undefined}:event.status==="failed"?{...x,status:"failed",message:event.message}:{...x,status:"uploading",message:undefined}));
   },()=>stop.current||!mounted.current);
  }finally{
   running.current=false;void qc.invalidateQueries({queryKey:["receipt-draft-queue",userId]});
   if(mounted.current){setBusy(false);onBusy(false);setStopping(false);setNotice("Upload run finished. Review each document's status; no AI extraction or expense posting was triggered.");}
  }
 }
 return <section className="space-y-3 rounded border p-3">
 <h3 className="font-medium">Bulk receipt upload</h3><p className="text-sm text-muted-foreground">Select up to 10 separate receipts (4 MB each). Originals are saved one at a time into your private review queue. One PDF must represent one purchase. No AI scan or expense posting runs automatically.</p>
 <OsInput label="Select receipt documents" type="file" multiple accept={pdfEnabled?"image/jpeg,image/png,image/webp,application/pdf":"image/jpeg,image/png,image/webp"} disabled={disabled||busy} onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";if(files.length)choose(files);}}/>
 {items.length>0&&<><div className="flex flex-wrap items-center gap-2"><OsButton disabled={disabled||busy||!pending.length} onClick={()=>void run(pending)}>Upload / retry {pending.length} document(s)</OsButton>{busy&&<OsButton variant="ghost" disabled={stopping} onClick={()=>{stop.current=true;setStopping(true);}}>Stop after current file</OsButton>}<OsButton variant="ghost" disabled={busy||disabled} onClick={()=>{setItems([]);setNotice("");}}>Clear local list</OsButton></div>
 <p className="text-xs">{items.filter(i=>i.status==="queued"||i.status==="existing_draft"||i.status==="already_posted").length} of {items.length} handled · {items.filter(i=>i.status==="failed"||i.status==="needs_original").length} need attention</p>
 <div className="space-y-2">{items.map(item=><div key={item.id} className="flex flex-wrap items-center gap-2 border-b pb-2"><div className="min-w-0 flex-1 text-sm"><p className="break-all">{item.file.name}</p><p className="text-xs text-muted-foreground">{Math.ceil(item.file.size/1024)} KB · {statusText[item.status]}</p>{item.message&&<p className="text-xs">{item.message}</p>}</div>{(item.status==="failed"||item.status==="needs_original")&&<OsButton variant="ghost" disabled={busy||disabled} onClick={()=>void run([item])}>Retry</OsButton>}{item.draftId&&<OsButton variant="ghost" disabled={busy||disabled} onClick={()=>onResume(item.draftId!)}>Open draft</OsButton>}</div>)}</div></>}
 {notice&&<p role="status" className="text-sm">{notice}</p>}
 <p className="text-xs text-muted-foreground">Local selection is not saved on navigation; successfully saved drafts remain in your review queue. Retry with the same local entry to reuse its draft identity. Existing posted receipt duplicate checks still apply.</p></section>;
}
