import {allocateReceipt} from "@/lib/receipts/receipt-allocation";
import {buildIntakeAssignments,restoreIntakeChoices,intakeReviewKey} from "@/lib/receipts/receipt-intake-allocation";
import {ReceiptBatchRecognition} from "./receipt-batch-recognition";
import {ReceiptBatchUpload} from "./receipt-batch-upload";
import {fingerprintReceipt,sameReceiptSource,receiptOriginalPath,RECEIPT_DOCUMENT_TYPES,type ReceiptMime,type ReceiptSource} from "@/lib/receipts/receipt-draft-source";
import type {Json} from "@/integrations/supabase/types";
import type {Database} from "@/lib/release-schema";
import {useEffect,useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {postReviewedReceiptFn,retainDraftOriginalFn} from "@/lib/receipts/receipt-post.functions";
import {useServerFn} from "@tanstack/react-start";
import {supabase} from "@/lib/release-client";
import {useCanWrite} from "@/lib/os-permissions";
import {useOsSession} from "@/lib/os-session";
import {extractReceiptFn} from "@/lib/receipts/receipt-intake.functions";
import {emptyReceiptItem,blankReceiptDraft,receiptSchema,reviewReceipt,type ReceiptDraft,type ReceiptItem} from "@/lib/receipts/receipt-review";
import {loadExpenseProjects} from "@/lib/expense-attribution";
import {OsCard,OsSectionTitle,OsField,money} from "./os-ui";
import {OsButton,OsInput,OsSelect} from "./os-form";
const blank=blankReceiptDraft;
function encode(file:File):Promise<string>{return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error("Unable to read image."));reader.onload=()=>{const data=String(reader.result).split(",")[1];if(!data)reject(Error("Image is empty."));else resolve(data);};reader.readAsDataURL(file);});}
export function ReceiptIntake(){
 const {data:session}=useOsSession(),permission=useCanWrite("finance");
 return permission.data===true&&session?.userId?<ReceiptIntakeWorkspace key={session.userId} userId={session.userId}/>:null;
}
type QueueRow=Database["public"]["Views"]["expense_receipt_draft_queue"]["Row"];
function ReceiptIntakeWorkspace({userId}:{userId:string}){
 const extract=useServerFn(extractReceiptFn);
 const projects=useQuery({queryKey:["expense-projects",userId],queryFn:()=>loadExpenseProjects(supabase)});
 const [file,setFile]=useState<File|null>(null),[draft,setDraft]=useState<ReceiptDraft>(blank),[project,setProject]=useState(""),[category,setCategory]=useState("");
 const qc=useQueryClient(),post=useServerFn(postReviewedReceiptFn),retain=useServerFn(retainDraftOriginalFn);
 const [id,setId]=useState<string>(()=>crypto.randomUUID()),[sourceUrl,setSourceUrl]=useState<string|null>(null);
 const [confirmed,setConfirmed]=useState(false),[duplicateAck,setDuplicateAck]=useState(false),[savedId,setSavedId]=useState<string|null>(null);
 const [source,setSource]=useState<ReceiptSource|null>(null),[revision,setRevision]=useState<number|null>(null),[retained,setRetained]=useState(false),[zoom,setZoom]=useState("fit"),[notice,setNotice]=useState("");
 const [batchBusy,setBatchBusy]=useState(false),[recognitionBusy,setRecognitionBusy]=useState(false);
 const [splitChoices,setSplitChoices]=useState<string[]>([]),[savedSplitKey,setSavedSplitKey]=useState<string|null>(null),[hasSavedSplit,setHasSavedSplit]=useState(false);
 const review=reviewReceipt(draft);
 const release=useQuery({queryKey:["receipt-allocation-release",userId],retry:false,queryFn:async()=>{const r=await supabase.from("receipt_allocation_release").select("enabled").eq("singleton",true).single();if(r.error)throw r.error;return r.data.enabled;}});
 const splitMode=project==="split";
 let splitAssignments:ReturnType<typeof buildIntakeAssignments>|null=null,splitPreview:ReturnType<typeof allocateReceipt>|null=null,splitIssue="";
 if(splitMode){try{splitAssignments=buildIntakeAssignments(splitChoices,draft.items.length,projects.data?.map(p=>p.id)??[]);splitPreview=allocateReceipt(draft,splitAssignments);}catch(e){splitIssue=e instanceof Error?e.message:"Allocation unavailable.";}}
 const splitKey=splitMode&&splitAssignments&&splitPreview?intakeReviewKey(draft,splitAssignments,category):null;
 const splitReady=!!splitKey&&splitKey===savedSplitKey&&revision!==null&&release.data===true&&!release.isFetching;
 const changeProject=(value:string)=>{setProject(value);setSplitChoices(draft.items.map(()=>""));setSavedSplitKey(null);setConfirmed(false);};
 const clearSplitLines=()=>{setSplitChoices([]);setSavedSplitKey(null);setConfirmed(false);};

 const pdfRelease=useQuery({queryKey:["receipt-pdf-release",userId],retry:false,queryFn:async()=>{const r=await supabase.from("receipt_pdf_release").select("enabled").eq("singleton",true).single();if(r.error)throw r.error;return r.data.enabled;}});
 const queue=useQuery({queryKey:["receipt-draft-queue",userId],retry:false,queryFn:async()=>{
  const r=await supabase.from("expense_receipt_draft_queue").select("*").eq("owner_id",userId).eq("status","draft").order("updated_at",{ascending:false}).order("id").limit(51);
  if(r.error)throw r.error;return r.data;
 }});
 const attach=useMutation({mutationFn:async(next:File)=>{
  if(next.type==="application/pdf"&&pdfRelease.data!==true)throw Error("PDF receipt processing is not enabled.");
  const fingerprint=await fingerprintReceipt(next);
  if(source&&!sameReceiptSource(source,fingerprint))throw Error("This image does not match the saved original. Choose the original file or start a new receipt.");
  return {next,fingerprint};
 },onSuccess:({next,fingerprint})=>{setFile(next);setSource(fingerprint);setNotice("");}});
 const saveDraft=useMutation({mutationFn:async()=>{
  if(!source||savedId)throw Error("Attach an original file first.");
  const parsed=receiptSchema.safeParse(draft);
  if(!parsed.success)throw Error("Correct invalid field formats before saving. Unknown amounts may be left blank.");
  if(category.length>100||project&&project!=="company"&&project!=="split"&&!projects.data?.some(p=>p.id===project))throw Error("Review category and project.");
  if(splitMode&&(!splitPreview||!splitAssignments||!review.valid))throw Error("Complete and reconcile all split assignments before saving, or choose a whole-expense attribution.");
  const values={review:parsed.data as unknown as NonNullable<Json>,project_id:project&&project!=="company"&&!splitMode?project:null,attribution_chosen:!!project,category,intake_assignments:splitMode?splitAssignments as unknown as NonNullable<Json>:null};
  const r=revision===null?await supabase.from("expense_receipt_drafts").insert({id,source_sha256:source.sha256,source_mime:source.mime,source_size:source.size,...values}).select("revision").single():await supabase.from("expense_receipt_drafts").update({...values,revision:revision+1}).eq("id",id).eq("owner_id",userId).eq("revision",revision).select("revision").maybeSingle();
  if(r.error||!r.data)throw Error(r.error?.message??"Draft changed; reopen the latest saved version.");
  const nextRevision=r.data.revision;
  // Save review metadata first. Storage failure must not discard the saved work.
  let originalRetained=retained,warning="";
  if(file){
   try{
    if(!sameReceiptSource(source,await fingerprintReceipt(file)))throw Error("Original changed.");
    const {data}=await supabase.auth.getSession();if(data.session?.user.id!==userId)throw Error("Sign in again.");
    await retain({data:{id,revision:nextRevision,mime:source.mime,base64:await encode(file)},headers:{Authorization:"Bearer "+data.session.access_token}});
    originalRetained=true;
   }catch{originalRetained=false;warning="Draft fields saved, but original retention could not be verified. Retry Save draft changes while the original is attached.";}
  }
  return {revision:nextRevision,retained:originalRetained,warning,splitKey};
 },onSuccess:r=>{setRevision(r.revision);setSavedSplitKey(r.splitKey);setHasSavedSplit(r.splitKey!==null);setRetained(r.retained);setNotice(r.warning||(r.retained?"Draft and original saved privately.":"Draft fields saved. Attach the original to retain it."));void qc.invalidateQueries({queryKey:["receipt-draft-queue",userId]});}});
 const archive=useMutation({mutationFn:async(row:QueueRow)=>{
  const r=await supabase.from("expense_receipt_drafts").update({archived:true,revision:row.revision+1}).eq("id",row.id).eq("owner_id",userId).eq("revision",row.revision).select("id").maybeSingle();
  if(r.error||!r.data)throw Error(r.error?.message??"Draft changed; refresh.");
 },onSuccess:()=>{void qc.invalidateQueries({queryKey:["receipt-draft-queue",userId]});}});

 useEffect(()=>{if(!file){setSourceUrl(null);return;}const url=URL.createObjectURL(file);setSourceUrl(url);return()=>URL.revokeObjectURL(url);},[file]);
 useEffect(()=>{setConfirmed(false);setDuplicateAck(false);},[draft,project,category,file,splitChoices]);
 const posting=useMutation({mutationFn:async()=>{
   if(!confirmed||!review.valid||!source||!file||file.size>4*1024*1024||!RECEIPT_DOCUMENT_TYPES.some(t=>t===file.type)||file.type==="application/pdf"&&pdfRelease.data!==true||!category.trim()||!project||!projects.data||(splitMode?!splitReady:hasSavedSplit||project!=="company"&&!projects.data.some(p=>p.id===project)))throw Error("Review the original, amounts, category and project before posting.");
   if(!sameReceiptSource(source,await fingerprintReceipt(file)))throw Error("Original image mismatch.");
   const {data}=await supabase.auth.getSession();if(data.session?.user.id!==userId)throw Error("Sign in again.");
   return post({data:{id,mime:file.type as ReceiptMime,base64:await encode(file),review:draft,projectId:project==="company"||splitMode?null:project,category:category.trim(),duplicateAcknowledged:duplicateAck,...(splitMode&&splitAssignments&&revision!==null?{split:{assignments:splitAssignments,draftRevision:revision}}:{})},headers:{Authorization:"Bearer "+data.session.access_token}});
 },onSuccess:r=>{setSavedId(r.expenseId);void qc.invalidateQueries({queryKey:["receipt-draft-queue",userId]});for(const key of ["os-financials","os-financial-record","os-project","os-projects","os-reports","os-command-center","os-accounting-workspace"])void qc.invalidateQueries({queryKey:[key]});}});
 const reset=()=>{setHasSavedSplit(false);clearSplitLines();setRetained(false);setSource(null);setRevision(null);setNotice("");attach.reset();saveDraft.reset();setId(crypto.randomUUID());setFile(null);setDraft(blank());setProject("");setCategory("");setSavedId(null);setConfirmed(false);setDuplicateAck(false);posting.reset();scan.reset();};

 const scan=useMutation({mutationFn:async()=>{
   if(!file||file.size>4*1024*1024||!RECEIPT_DOCUMENT_TYPES.some(t=>t===file.type)||file.type==="application/pdf"&&pdfRelease.data!==true)throw Error("Choose a JPEG, PNG, WebP or PDF document up to 4 MB.");
   const {data}=await supabase.auth.getSession();if(data.session?.user.id!==userId)throw Error("Sign in again.");
   return extract({data:{mime:file.type as ReceiptMime,base64:await encode(file)},headers:{Authorization:"Bearer "+data.session.access_token}});
 },onSuccess:r=>{clearSplitLines();setDraft(r);}});
 const updateItem=(index:number,key:keyof ReceiptItem,value:string)=>{clearSplitLines();setDraft(d=>({...d,items:d.items.map((i,n)=>n===index?{...i,[key]:key==="description"?value:value||null}:i)}));};
 const set=(key:"vendor"|"date"|"receiptNumber"|"currency"|"subtotal"|"tax"|"discount"|"otherCharges"|"total",value:string)=>setDraft(d=>({...d,[key]:value||null}));
 const restore=useMutation({mutationFn:async(draftId:string)=>{
  const {data:auth}=await supabase.auth.getUser();if(auth.user?.id!==userId)throw Error("Sign in again.");
  const r=await supabase.from("expense_receipt_draft_queue").select("*").eq("id",draftId).eq("owner_id",userId).eq("status","draft").maybeSingle();
  if(r.error||!r.data)throw Error("Draft unavailable; refresh the queue.");
  const row=r.data,parsed=receiptSchema.safeParse(row.review);
  if(!parsed.success)throw Error("Saved review format is invalid.");
  const fingerprint:ReceiptSource={sha256:row.source_sha256,mime:row.source_mime as ReceiptMime,size:row.source_size};
  let original:File|null=null;
  if(row.original_retained){
   try{
    const path=receiptOriginalPath(userId,row.id,fingerprint);
    const downloaded=await supabase.storage.from("expense-receipts").download(path);
    if(downloaded.error||!downloaded.data)throw Error("Original unavailable.");
    const file=new File([downloaded.data],path.split("/").pop()!,{type:fingerprint.mime});
    if(!sameReceiptSource(fingerprint,await fingerprintReceipt(file)))throw Error("Original mismatch.");
    original=file;
   }catch{/* Preserve draft fields; user can reattach the verified source. */}
  }
  const {data:currentAuth}=await supabase.auth.getUser();if(currentAuth.user?.id!==userId)throw Error("Sign in again.");
  const current=await supabase.from("expense_receipt_draft_queue").select("revision,status").eq("id",draftId).eq("owner_id",userId).maybeSingle();
  if(current.error||current.data?.status!=="draft"||current.data.revision!==row.revision)throw Error("Draft changed during restore; reopen the latest revision.");
  return {row,draft:parsed.data,fingerprint,original};
 },onSuccess:({row,draft,fingerprint,original})=>{
  reset();setId(row.id);setRevision(row.revision);setSource(fingerprint);setFile(original);setRetained(!!original);
  setDraft(draft);setProject(row.intake_assignments!==null?"split":row.attribution_chosen?row.project_id??"company":"");setCategory(row.category);
  setHasSavedSplit(row.intake_assignments!==null);
  if(row.intake_assignments!==null){try{const choices=restoreIntakeChoices(row.intake_assignments,draft.items.length);setSplitChoices(choices);setSavedSplitKey(intakeReviewKey(draft,choices.map((p,line)=>({line,project_id:p==="company"?null:p})),row.category));}catch{setSplitChoices([]);setSavedSplitKey(null);}}
  setNotice(original?"Draft reopened with its verified original.":"Draft reopened. Reattach the matching original file before posting.");
 }});
 const editorBusy=scan.isPending||posting.isPending||attach.isPending||saveDraft.isPending||archive.isPending||restore.isPending;
 const busy=editorBusy||batchBusy||recognitionBusy;
 const resumeId=(draftId:string)=>{
  if((source||draft.vendor)&&!savedId&&!window.confirm("Open another saved draft? Unsaved edits in the current review will be discarded."))return;
  restore.mutate(draftId);
 };
 const resume=(row:QueueRow)=>resumeId(row.id);
 return <OsCard className="mb-5 space-y-4">
 <OsSectionTitle>Itemized receipt intake</OsSectionTitle>
 <p className="text-sm text-muted-foreground">Scan a receipt photo or enter every purchase line manually. AI output is editable and must be checked against the original. Confirm all lines and choose a project or company expense. Posting retains the original privately and creates one expense.</p>
 <ReceiptBatchUpload userId={userId} pdfEnabled={pdfRelease.data===true} disabled={editorBusy||recognitionBusy} onBusy={setBatchBusy} onResume={resumeId}/>
 <ReceiptBatchRecognition userId={userId} rows={queue.error?[]:(queue.data??[]).slice(0,50)} currentId={id} pdfEnabled={pdfRelease.data===true} disabled={editorBusy||batchBusy||queue.isFetching} onBusy={setRecognitionBusy} onResume={resumeId}/>
 <section className="rounded border p-3 space-y-2"><div className="flex items-center justify-between gap-2"><h3 className="font-medium">Your saved receipt review queue</h3><OsButton variant="ghost" disabled={busy||queue.isFetching} onClick={()=>void queue.refetch()}>Refresh</OsButton></div>
 {queue.error?<p role="alert">Saved drafts unavailable. Verify receipt migrations 0058–0060. Manual intake is still available.</p>:queue.isLoading?<p>Loading drafts…</p>:!queue.data?.length?<p className="text-sm text-muted-foreground">No outstanding saved drafts.</p>:<div className="space-y-2">{queue.data.slice(0,50).map(row=><div key={row.id} className="flex flex-wrap items-center gap-2 border-b pb-2"><div className="mr-auto text-sm"><p className="font-medium">{(row.review as {vendor?:string|null})?.vendor||"Untitled receipt"}</p><p className="text-xs text-muted-foreground">Revision {row.revision} · {row.original_retained?"Original retained":"Original needs attachment"} · {new Date(row.updated_at).toLocaleString()}</p></div><OsButton variant="ghost" disabled={busy} onClick={()=>resume(row)}>Resume</OsButton><OsButton variant="ghost" disabled={busy||row.id===id} onClick={()=>{if(window.confirm("Archive this saved draft? It will no longer appear in your review queue."))archive.mutate(row);}}>Archive</OsButton></div>)}</div>}
 {queue.data&&queue.data.length>50&&<p className="text-xs">Showing latest 50 outstanding drafts. Archive completed or unwanted drafts to reveal older ones.</p>}
 {archive.error&&<p role="alert">{archive.error.message}</p>}{restore.error&&<p role="alert">{restore.error.message}</p>}</section>
 <div className="flex flex-wrap items-end gap-3"><OsInput key={id} label={source&&!file?"Reattach matching original":"Receipt image"} type="file" accept={pdfRelease.data===true?"image/jpeg,image/png,image/webp,application/pdf":"image/jpeg,image/png,image/webp"} disabled={busy||!!savedId} onChange={e=>{const next=e.target.files?.[0];if(next)attach.mutate(next);e.target.value="";}}/><OsButton variant="ghost" disabled={busy} onClick={()=>{if(savedId||!source||window.confirm("Start a new receipt? Unsaved edits will be discarded."))reset();}}>New receipt</OsButton><OsButton disabled={!file||busy||!!savedId} onClick={()=>{if(!revision||window.confirm("Replace current extracted review with a new scan?"))scan.mutate();}}>{scan.isPending?"Reading receipt…":"Extract itemized receipt"}</OsButton></div>
 {scan.error&&<p role="alert" className="text-sm text-destructive">{scan.error.message}</p>}
 {draft.warnings.length>0&&<div className="text-sm text-accent">{draft.warnings.map((w,i)=><p key={i}>{w}</p>)}</div>}
 {pdfRelease.data!==true&&<p className="text-xs text-muted-foreground">PDF support remains disabled pending document processing acceptance.</p>}
 {attach.error&&<p role="alert">{attach.error.message}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
 <div className="grid gap-4 xl:grid-cols-[minmax(240px,0.85fr)_minmax(0,1.6fr)]">
 <aside className="self-start rounded border p-3 xl:sticky xl:top-3"><div className="mb-2 flex items-center justify-between gap-2"><h3 className="font-medium">Original receipt</h3><OsSelect aria-label="Receipt zoom" value={zoom} onChange={e=>setZoom(e.target.value)}><option value="fit">Fit</option><option value="100%">100%</option><option value="150%">150%</option><option value="200%">200%</option></OsSelect></div>
 {sourceUrl&&source?.mime==="application/pdf"?<div className="space-y-2"><p className="text-sm">PDF document · review every page in your device PDF viewer before posting.</p><a className="text-sm underline" href={sourceUrl} download="original-receipt.pdf">Open original PDF in your PDF viewer (save file)</a></div>:sourceUrl?<div className="max-h-[70vh] overflow-auto bg-muted"><img src={sourceUrl} alt="Uploaded original receipt" style={zoom==="fit"?{width:"100%",height:"auto"}:{width:zoom,maxWidth:"none",height:"auto"}}/></div>:<p className="text-sm text-muted-foreground">{source?"Reattach the matching original to review it.":"Attach a receipt document to review alongside extracted fields."}</p>}
 {source&&<p className="mt-2 text-xs text-muted-foreground">{file?"Original attached":"Original not attached"} · {retained?"Saved privately":"Not verified in storage"} · {Math.ceil(source.size/1024)} KB</p>}</aside>
 <fieldset disabled={busy||!!savedId} className="min-w-0 space-y-4">
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 <OsInput label="Vendor" value={draft.vendor??""} onChange={e=>set("vendor",e.target.value)}/>
 <OsInput label="Receipt date" type="date" value={draft.date??""} onChange={e=>set("date",e.target.value)}/>
 <OsInput label="Receipt / invoice number" value={draft.receiptNumber??""} onChange={e=>set("receiptNumber",e.target.value)}/>
 <OsInput label="Currency (USD)" value={draft.currency??""} maxLength={3} onChange={e=>set("currency",e.target.value.toUpperCase())}/>
 </div>
 <div className="space-y-2">{draft.items.map((i,n)=><div key={n} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-4">
 <OsInput label={"Item "+(n+1)+" description"} value={i.description} onChange={e=>updateItem(n,"description",e.target.value)}/>
 <OsInput label="SKU / item code" value={i.sku??""} onChange={e=>updateItem(n,"sku",e.target.value)}/>
 <OsInput label="Quantity" inputMode="decimal" value={i.quantity??""} onChange={e=>updateItem(n,"quantity",e.target.value)}/>
 <OsInput label="Unit" value={i.unit??""} onChange={e=>updateItem(n,"unit",e.target.value)}/>
 <OsInput label="Unit price" inputMode="decimal" value={i.unitPrice??""} onChange={e=>updateItem(n,"unitPrice",e.target.value)}/>
 <OsInput label="Printed line total" inputMode="decimal" value={i.lineTotal??""} onChange={e=>updateItem(n,"lineTotal",e.target.value)}/>
 <OsButton variant="ghost" onClick={()=>{clearSplitLines();setDraft(d=>({...d,items:d.items.filter((_,j)=>j!==n)}));}}>Remove line</OsButton></div>)}</div>
 <OsButton variant="ghost" disabled={draft.items.length>=200} onClick={()=>{clearSplitLines();setDraft(d=>({...d,items:[...d.items,emptyReceiptItem()]}));}}>Add purchase line</OsButton>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{(["subtotal","tax","discount","otherCharges","total"] as const).map(k=><OsInput key={k} label={({subtotal:"Printed subtotal",tax:"Tax",discount:"Receipt-level discount",otherCharges:"Other charges",total:"Printed total"})[k]} inputMode="decimal" value={draft[k]??""} onChange={e=>set(k,e.target.value)}/>)}</div>
 <div className="grid gap-3 sm:grid-cols-2"><OsSelect label="Proposed expense attribution" value={project} onChange={e=>changeProject(e.target.value)} disabled={projects.isLoading||!!projects.error}><option value="">Choose attribution</option><option value="company">Company expense (no project)</option><option value="split">Allocate individual purchase lines</option>{projects.data?.map(p=><option key={p.id} value={p.id}>{p.project_code} · {p.name} ({p.status})</option>)}</OsSelect><OsInput label="Proposed expense category" value={category} onChange={e=>setCategory(e.target.value)}/></div>
 {splitMode&&<section className="space-y-3 rounded border p-3"><h3 className="font-medium">Split project attribution</h3><p className="text-xs text-muted-foreground">Choose a project or company overhead for every purchase line. Item edits clear assignments to prevent shifted line indexes. Shared taxes, discounts and charges are prorated by positive printed line amounts.</p>
 {draft.items.map((item,line)=><div key={line} className="grid gap-2 border-b pb-2 sm:grid-cols-2"><div className="text-sm">{line+1}. {item.description||"Unnamed line"} · {item.lineTotal??"Needs amount"}{splitPreview&&<p className="text-xs">Allocated {money(splitPreview.lines[line]!.totalCents/100)}</p>}</div><OsSelect label={"Project for line "+(line+1)} value={splitChoices[line]??""} onChange={e=>{setSplitChoices(old=>draft.items.map((_,i)=>i===line?e.target.value:old[i]??""));setConfirmed(false);}}><option value="">Choose project</option><option value="company">Company overhead</option>{projects.data?.map(p=><option key={p.id} value={p.id}>{p.project_code} · {p.name}</option>)}</OsSelect></div>)}
 {splitIssue&&<p role="status" className="text-sm">{splitIssue}</p>}
 {splitPreview&&<div className="space-y-1">{splitPreview.projects.map(p=><div key={p.project_id??"company"} className="flex justify-between text-sm"><span>{p.project_id?projects.data?.find(x=>x.id===p.project_id)?.name??p.project_id:"Company overhead"}</span><span>{money(p.totalCents/100)}</span></div>)}<p className="font-medium text-sm">Reconciled total: {money(splitPreview.totalCents/100)}</p></div>}
 <p className="text-xs">{release.data!==true?"Split posting disabled pending reporting acceptance. You can save a complete allocation draft.":splitReady?"Saved allocation matches current review.":"Save the complete allocation draft before posting."}</p></section>}
 </fieldset>
 </div>
 {projects.error&&<p role="alert" className="text-sm text-destructive">Unable to load project choices.</p>}
 <div className="grid gap-3 sm:grid-cols-3"><OsField label="Item subtotal" value={review.itemSubtotal===null?"Needs review":money(review.itemSubtotal)}/><OsField label="Calculated total" value={review.expectedTotal===null?"Needs review":money(review.expectedTotal)}/><OsField label="Difference" value={review.difference===null?"Unknown":money(review.difference)}/></div>
 {review.issues.map(issue=><p key={issue} className="text-sm text-muted-foreground">{issue}</p>)}
 {!savedId&&<div className="flex flex-wrap items-center gap-2"><OsButton variant="ghost" disabled={!source||busy} onClick={()=>saveDraft.mutate()}>{saveDraft.isPending?"Saving…":revision===null?"Save review draft":"Save draft changes"}</OsButton>{revision!==null&&<span className="text-xs text-muted-foreground">Saved revision {revision}</span>}{saveDraft.error&&<p role="alert">{saveDraft.error.message}</p>}</div>}
 {savedId?<div role="status" className="space-y-2"><p className="font-medium">Expense posted with original receipt and reviewed purchase lines{splitMode?" and published project allocations":""}.</p><OsButton onClick={reset}>Start another receipt</OsButton></div>:<div className="space-y-3">
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/><span>I compared every purchase line and total to the original file, resolved any recognition warnings, and confirmed the category and project attribution.</span></label>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={duplicateAck} disabled={busy} onChange={e=>setDuplicateAck(e.target.checked)}/><span>I reviewed any matching vendor/date/amount expenses and confirmed this is a distinct purchase. Leave unchecked unless that review was performed.</span></label>
 {!splitMode&&hasSavedSplit&&<p role="status" className="text-sm">Save the new whole-expense attribution before posting; the saved draft still contains split assignments.</p>}
 {posting.error&&<p role="alert" className="text-sm text-destructive">{posting.error.message}</p>}
 <OsButton disabled={!confirmed||!review.valid||!file||!project||!category.trim()||!projects.data||busy||(splitMode?!splitReady:hasSavedSplit)||source?.mime==="application/pdf"&&pdfRelease.data!==true} onClick={()=>posting.mutate()}>{posting.isPending?"Posting expense…":"Confirm and post expense"}</OsButton>
 <p className="text-xs text-muted-foreground">No expense is saved until posting succeeds. If a request fails, retry the unchanged draft. An original file may already be retained; exact duplicates are blocked. Save review draft to retain entered fields. Unsaved edits are discarded when leaving. Saved drafts retain the original when storage succeeds. Reopen and verify the original; posting approvals are never saved. If retention fails, reattach the matching original and save again.</p></div>}
 </OsCard>;
}
