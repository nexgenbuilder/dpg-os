import {useEffect,useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {postReviewedReceiptFn} from "@/lib/receipts/receipt-post.functions";
import {useServerFn} from "@tanstack/react-start";
import {supabase} from "@/integrations/supabase/client";
import {useCanWrite} from "@/lib/os-permissions";
import {useOsSession} from "@/lib/os-session";
import {extractReceiptFn} from "@/lib/receipts/receipt-intake.functions";
import {emptyReceiptItem,reviewReceipt,type ReceiptDraft,type ReceiptItem} from "@/lib/receipts/receipt-review";
import {loadExpenseProjects} from "@/lib/expense-attribution";
import {OsCard,OsSectionTitle,OsField,money} from "./os-ui";
import {OsButton,OsInput,OsSelect} from "./os-form";
const blank=():ReceiptDraft=>({vendor:null,date:null,receiptNumber:null,currency:null,items:[emptyReceiptItem()],subtotal:null,tax:null,discount:null,otherCharges:null,total:null,warnings:[]});
function encode(file:File):Promise<string>{return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error("Unable to read image."));reader.onload=()=>{const data=String(reader.result).split(",")[1];if(!data)reject(Error("Image is empty."));else resolve(data);};reader.readAsDataURL(file);});}
export function ReceiptIntake(){
 const {data:session}=useOsSession(),permission=useCanWrite("finance"),extract=useServerFn(extractReceiptFn);
 const projects=useQuery({queryKey:["expense-projects",session?.userId],enabled:permission.data===true&&!!session?.userId,queryFn:()=>loadExpenseProjects(supabase)});
 const [file,setFile]=useState<File|null>(null),[draft,setDraft]=useState<ReceiptDraft>(blank),[project,setProject]=useState(""),[category,setCategory]=useState("");
 const qc=useQueryClient(),post=useServerFn(postReviewedReceiptFn);
 const [id,setId]=useState(()=>crypto.randomUUID()),[sourceUrl,setSourceUrl]=useState<string|null>(null);
 const [confirmed,setConfirmed]=useState(false),[duplicateAck,setDuplicateAck]=useState(false),[savedId,setSavedId]=useState<string|null>(null);
 const review=reviewReceipt(draft);
 useEffect(()=>{if(!file){setSourceUrl(null);return;}const url=URL.createObjectURL(file);setSourceUrl(url);return()=>URL.revokeObjectURL(url);},[file]);
 useEffect(()=>{setConfirmed(false);setDuplicateAck(false);},[draft,project,category,file]);
 const posting=useMutation({mutationFn:async()=>{
   if(!confirmed||!review.valid||!file||file.size>4*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type)||!category.trim()||!project||!projects.data||project!=="company"&&!projects.data.some(p=>p.id===project))throw Error("Review the original, amounts, category and project before posting.");
   const {data}=await supabase.auth.getSession();if(!data.session)throw Error("Sign in again.");
   return post({data:{id,mime:file.type as "image/jpeg"|"image/png"|"image/webp",base64:await encode(file),review:draft,projectId:project==="company"?null:project,category:category.trim(),duplicateAcknowledged:duplicateAck},headers:{Authorization:"Bearer "+data.session.access_token}});
 },onSuccess:r=>{setSavedId(r.expenseId);for(const key of ["os-financials","os-financial-record","os-project","os-projects","os-reports","os-command-center","os-accounting-workspace"])void qc.invalidateQueries({queryKey:[key]});}});
 const reset=()=>{setId(crypto.randomUUID());setFile(null);setDraft(blank());setProject("");setCategory("");setSavedId(null);setConfirmed(false);setDuplicateAck(false);posting.reset();scan.reset();};

 const scan=useMutation({mutationFn:async()=>{
   if(!file||file.size>4*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Choose a JPEG, PNG or WebP image up to 4 MB.");
   const {data}=await supabase.auth.getSession();if(!data.session)throw Error("Sign in again.");
   return extract({data:{mime:file.type as "image/jpeg"|"image/png"|"image/webp",base64:await encode(file)},headers:{Authorization:"Bearer "+data.session.access_token}});
 },onSuccess:setDraft});
 const updateItem=(index:number,key:keyof ReceiptItem,value:string)=>setDraft(d=>({...d,items:d.items.map((i,n)=>n===index?{...i,[key]:key==="description"?value:value||null}:i)}));
 const set=(key:"vendor"|"date"|"receiptNumber"|"currency"|"subtotal"|"tax"|"discount"|"otherCharges"|"total",value:string)=>setDraft(d=>({...d,[key]:value||null}));
 if(permission.data!==true)return null;
 return <OsCard className="mb-5 space-y-4">
 <OsSectionTitle>Itemized receipt intake</OsSectionTitle>
 <p className="text-sm text-muted-foreground">Scan a receipt photo or enter every purchase line manually. AI output is editable and must be checked against the original. Confirm all lines and choose a project or company expense. Posting retains the original privately and creates one expense.</p>
 <div className="flex flex-wrap items-end gap-3"><OsInput label="Receipt image" type="file" accept="image/jpeg,image/png,image/webp" disabled={scan.isPending||posting.isPending||!!savedId} onChange={e=>{setFile(e.target.files?.[0]??null);setDraft(blank());setId(crypto.randomUUID());scan.reset();posting.reset();}}/><OsButton disabled={!file||scan.isPending||posting.isPending||!!savedId} onClick={()=>scan.mutate()}>{scan.isPending?"Reading receipt…":"Extract itemized receipt"}</OsButton></div>
 {scan.error&&<p role="alert" className="text-sm text-destructive">{scan.error.message}</p>}
 {draft.warnings.length>0&&<div className="text-sm text-accent">{draft.warnings.map((w,i)=><p key={i}>{w}</p>)}</div>}
 {sourceUrl&&<details><summary className="cursor-pointer text-sm font-medium">Review original image</summary><img src={sourceUrl} alt="Uploaded original receipt" className="mt-2 max-h-[480px] max-w-full object-contain"/></details>}
 <fieldset disabled={scan.isPending||posting.isPending||!!savedId} className="space-y-4">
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
 <OsButton variant="ghost" onClick={()=>setDraft(d=>({...d,items:d.items.filter((_,j)=>j!==n)}))}>Remove line</OsButton></div>)}</div>
 <OsButton variant="ghost" disabled={draft.items.length>=200} onClick={()=>setDraft(d=>({...d,items:[...d.items,emptyReceiptItem()]}))}>Add purchase line</OsButton>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{(["subtotal","tax","discount","otherCharges","total"] as const).map(k=><OsInput key={k} label={({subtotal:"Printed subtotal",tax:"Tax",discount:"Receipt-level discount",otherCharges:"Other charges",total:"Printed total"})[k]} inputMode="decimal" value={draft[k]??""} onChange={e=>set(k,e.target.value)}/>)}</div>
 <div className="grid gap-3 sm:grid-cols-2"><OsSelect label="Proposed expense attribution" value={project} onChange={e=>setProject(e.target.value)} disabled={projects.isLoading||!!projects.error}><option value="">Choose attribution</option><option value="company">Company expense (no project)</option>{projects.data?.map(p=><option key={p.id} value={p.id}>{p.project_code} · {p.name} ({p.status})</option>)}</OsSelect><OsInput label="Proposed expense category" value={category} onChange={e=>setCategory(e.target.value)}/></div>
 </fieldset>
 {projects.error&&<p role="alert" className="text-sm text-destructive">Unable to load project choices.</p>}
 <div className="grid gap-3 sm:grid-cols-3"><OsField label="Item subtotal" value={review.itemSubtotal===null?"Needs review":money(review.itemSubtotal)}/><OsField label="Calculated total" value={review.expectedTotal===null?"Needs review":money(review.expectedTotal)}/><OsField label="Difference" value={review.difference===null?"Unknown":money(review.difference)}/></div>
 {review.issues.map(issue=><p key={issue} className="text-sm text-muted-foreground">{issue}</p>)}
 {savedId?<div role="status" className="space-y-2"><p className="font-medium">Expense posted with original receipt and reviewed purchase lines.</p><OsButton onClick={reset}>Start another receipt</OsButton></div>:<div className="space-y-3">
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={posting.isPending||scan.isPending} onChange={e=>setConfirmed(e.target.checked)}/><span>I compared every purchase line and total to the original image, resolved any recognition warnings, and confirmed the category and project attribution.</span></label>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={duplicateAck} disabled={posting.isPending} onChange={e=>setDuplicateAck(e.target.checked)}/><span>I reviewed any matching vendor/date/amount expenses and confirmed this is a distinct purchase. Leave unchecked unless that review was performed.</span></label>
 {posting.error&&<p role="alert" className="text-sm text-destructive">{posting.error.message}</p>}
 <OsButton disabled={!confirmed||!review.valid||!file||!project||!category.trim()||!projects.data||posting.isPending||scan.isPending} onClick={()=>posting.mutate()}>{posting.isPending?"Posting expense…":"Confirm and post expense"}</OsButton>
 <p className="text-xs text-muted-foreground">No expense is saved until posting succeeds. If a request fails, retry the unchanged draft. An original file may already be retained; exact duplicates are blocked. Leaving this tab discards local edits.</p></div>}
 </OsCard>;
}
