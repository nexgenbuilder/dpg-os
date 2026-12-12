import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { withReleaseSchema } from "@/lib/release-schema";
import { OsButton, OsInput, OsSelect, OsTextarea } from "./os-form";
import { OsCard } from "./os-ui";

type Names = Map<string,string>;
type Props = {user:string;owner:boolean;vendors:Names;materials:Names};
type Doc = {id:string;filename:string;kind:string;status:string;revision:number;review_id:string|null;project_id:string|null;batch_id:string;share_source:boolean;note:string|null};
type Line = {description:string;sku:string;locator:string;amount:string;quantity:string;unit:string;unit_price:string;canonical_unit:string;conversion_basis:string;factor:string;material_id:string};
type Review = {id:string;document_id:string;proposal:{supplier:string;vendor_id:string;reference:string;rationale:string;total:string;currency:string;date:string;adjustment:string;lines:Line[]}};
type Rate = {snapshot:string;vendor:string;material:string;sku:string;unit:string;samples:number;rate:number;low:number;high:number;latest:string;oldest:string;reviewed_at:string|null;sources:[string,number][]};
type Mapping = {vendor:string;material:string;sku:string;observed_unit:string;canonical_unit:string;factor:number;source_review:string};
type Item = {review_id:string;kind:string;item:Line;project_id:string|null;supplier:string;normalized_quantity:number|null;unit:string|null;amount:number|null};
type Project = {id:string;project_code:string;name:string};
const kinds = ["supplier_invoice","receipt","material_list","quote","subcontractor_bill","credit","customer_invoice","other"];
const pages = {queue:20,mappings:30,lines:30,rates:15};
const labels = {queue:"Documents",mappings:"Supplier SKUs",lines:"Project lines",rates:"Rate recommendations"};
type Mode=keyof typeof pages;

async function rpc<T>(action:string,p:Json):Promise<T>{
  const {data,error}=await withReleaseSchema(supabase).rpc("cost_workspace",{action,p});
  if(error)throw new Error(error.code==="P0001"?error.message:"Workspace request failed. Check access and input.");
  return data as T;
}
async function encode(file:File){
  if(!file.size || file.size>2097152)throw Error("Use a nonempty file up to 2 MiB.");
  const bytes=new Uint8Array(await file.arrayBuffer());
  let text="";
  for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(text);
}
async function download(id:string,name:string){
  try {
    const {base64}=await rpc<{base64:string}>("read",{mode:"source",document_id:id});
    const blob=new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:"application/octet-stream"});
    const a=document.createElement("a");
    a.download=name;a.href=URL.createObjectURL(blob);a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  } catch { toast.error("Unable to retrieve original."); }
}

export function CostWorkspace(props:Props){
  const client=useQueryClient();
  const [mode,setMode]=useState<Mode>("queue");
  const [query,setQuery]=useState("");
  const [offset,setOffset]=useState(0);
  const [kind,setKind]=useState(kinds[0]!);
  const [project,setProject]=useState("");
  const [share,setShare]=useState(false);
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState<string[]>([]);
  const [selected,setSelected]=useState("");
  const [reason,setReason]=useState("");
  const key=["cost-workspace",props.user];
  const projects=useQuery({queryKey:[...key,"projects"],queryFn:async()=>{
    const {data,error}=await supabase.from("projects").select("id,project_code,name").like("project_code","DEMO-P-%").order("project_code");
    if(error)throw error;
    return data as Project[];
  }});
  const result=useQuery({queryKey:[...key,mode,query,offset],gcTime:0,
    queryFn:()=>rpc<(Doc|Mapping|Rate|Item)[]>("read",{mode,query,offset}),retry:false});
  const review=useQuery({queryKey:[...key,"review",selected],enabled:!!selected,gcTime:0,
    queryFn:()=>rpc<Review[]>("read",{mode:"review",document_id:selected}),retry:false});
  const refresh=()=>client.invalidateQueries({queryKey:key});
  function change(view:Mode,term=""){
    setMode(view);setOffset(0);setQuery(term);setSelected("");setReason("");
  }
  async function upload(files:File[]){
    if(!files.length)return;
    if(files.length>100 || (kind==="material_list"&&!project)){toast.error("Select up to 100 files and link material lists to a project.");return;}
    setBusy(true);setProgress([]);
    const batch_id=crypto.randomUUID();
    try{
      for(const file of files){
        let status:string;
        try{
          const r=await rpc<{duplicate?:boolean}>("upload",{batch_id,filename:file.name,kind,project_id:project,share_source:share,base64:await encode(file)});
          status=r.duplicate?"Duplicate skipped":"Saved";
        }catch(e){status=e instanceof Error?e.message:"Failed";}
        setProgress(old=>[...old,file.name+" · "+status]);
      }
      change("queue");setShare(false);await refresh();
    }finally{setBusy(false);}
  }
  async function decide(action:string,p:Json,message:string){
    if(!window.confirm(message))return;
    setBusy(true);
    try{
      await rpc(action,p);toast.success("Decision recorded.");setSelected("");setReason("");await refresh();
    }catch(e){toast.error(e instanceof Error?e.message:"Review failed.");}
    finally{setBusy(false);}
  }
  const rows=result.data??[];
  const r=review.data?.[0];
  const x=r?.proposal;
  const projectName=(id:string|null)=>projects.data?.find(a=>a.id===id)?.name??id??"Unassigned";
  return <section className="space-y-4 text-sm">
    <OsCard>
      <h2 className="text-lg font-semibold">Import historical evidence</h2>
      <p className="my-2 text-muted-foreground">Staging pilot · Use synthetic files only. Group each batch by type and project. No expense, invoice or catalog entry is posted.</p>
      <fieldset disabled={busy} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Document type<OsSelect value={kind} onChange={e=>setKind(e.target.value)}>{kinds.map(k=><option key={k} value={k}>{k.replaceAll("_"," ")}</option>)}</OsSelect></label>
          <label>Project<OsSelect value={project} onChange={e=>setProject(e.target.value)}><option value="">Unassigned</option>{projects.data?.map(a=><option key={a.id} value={a.id}>{a.project_code} · {a.name}</option>)}</OsSelect></label>
        </div>
        <label className="flex items-start gap-2"><input type="checkbox" checked={share} onChange={e=>setShare(e.target.checked)}/>Allow authorized owner agents to read original files in this batch. They can always see filenames, project links and proposals.</label>
        <label className="block rounded-lg border border-dashed p-4">Select up to 100 files · 2 MiB each · PDF, PNG, JPEG, CSV, TSV, TXT or XLSX
          <input className="mt-2 block w-full" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.csv,.tsv,.txt,.xlsx" onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";void upload(files);}}/>
        </label>
      </fieldset>
      <div role="status" className="max-h-32 overflow-auto break-words">{progress.map((s,i)=><p key={i}>{s}</p>)}{busy&&"Working…"}</div>
    </OsCard>
    <div className="flex flex-wrap gap-2">{(Object.keys(pages) as Mode[]).map(k=><OsButton key={k} variant={mode===k?"primary":"ghost"} onClick={()=>change(k)}>{labels[k]}</OsButton>)}</div>
    <div className="flex gap-2"><OsInput aria-label="Search workspace" placeholder="Search these records" value={query} maxLength={150} onChange={e=>change(mode,e.target.value)}/><OsButton variant="ghost" onClick={()=>void refresh()}>Refresh</OsButton></div>
    {result.isError?<p role="alert">Workspace unavailable. Check deployment and access.</p>:result.isLoading?<p>Loading evidence…</p>:rows.length===0?<p>No matching records.</p>:null}
    {mode==="queue"&&(rows as Doc[]).map(d=><OsCard key={d.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 break-all"><strong>{d.filename}</strong> · {d.kind.replaceAll("_"," ")}
          <p>{projectName(d.project_id)} · {d.revision?d.status+" v"+d.revision:"Awaiting agent"} · {d.share_source?"Original shared":"Original restricted"}</p></div>
        <div className="flex flex-wrap gap-2">
          <OsButton variant="ghost" onClick={()=>void download(d.id,d.filename)}>Original</OsButton>
          <OsButton variant="ghost" onClick={()=>change("queue",d.batch_id)}>Batch</OsButton>
          {d.project_id&&<OsButton variant="ghost" onClick={()=>change("lines",d.project_id!)}>Project lines</OsButton>}
          {d.review_id&&<OsButton onClick={()=>{setSelected(selected===d.review_id?"":d.review_id!);setReason("");}}>{selected===d.review_id?"Close":"Review"}</OsButton>}
        </div>
      </div>
      {d.note&&<p className="mt-2">Returned · {d.note}</p>}
      {selected===d.review_id&&r&&x&&r.id===selected&&<div className="mt-4 space-y-3 border-t pt-3">
        <p><strong>{x.supplier}</strong> → {props.vendors.get(x.vendor_id)??"Unmatched vendor"} · {x.reference} · {x.date}</p>
        <p>{x.rationale}</p>
        {x.lines.map((l,i)=><div key={i} className="rounded-lg bg-muted p-3 break-words">
          <strong>{l.sku} · {l.description}</strong> → {props.materials.get(l.material_id)??"Unmatched material"}
          <p>{l.quantity} {l.unit} · {l.unit_price||"No printed price"} · Line total {l.amount||"—"} · {l.locator}</p>
          <p>1 {l.unit} = {l.factor} {l.canonical_unit} · {l.conversion_basis}</p>
        </div>)}
        <p>Adjustment {x.adjustment||"—"} · Total {x.currency} {x.total||"—"}</p>
        {props.owner&&d.status==="pending"&&<>
          <OsTextarea placeholder="Explain corrections for the agent" value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/>
          <div className="flex flex-wrap gap-2">
            <OsButton variant="ghost" disabled={busy||!reason.trim()} onClick={()=>void decide("return",{review_id:r.id,note:reason},"Return this revision to the agent?")}>Return for correction</OsButton>
            <OsButton disabled={busy||!!reason.trim()} onClick={()=>void decide("approve_mapping",{review_id:r.id},"Confirm supplier, SKU, conversions and amounts against the original? Only receipts and supplier invoices contribute costs.")}>Approve mapping</OsButton>
          </div>
        </>}
      </div>}
    </OsCard>)}
    {review.isError&&<p role="alert">Could not load revision.</p>}
    {mode==="mappings"&&(rows as Mapping[]).map(m=><OsCard key={JSON.stringify([m.source_review,m.sku,m.observed_unit])}>
      <strong>{m.vendor} · {m.sku}</strong> → {m.material}
      <p>1 {m.observed_unit} = {m.factor} {m.canonical_unit}</p>
      <OsButton variant="ghost" onClick={()=>change("rates",m.sku)}>Find rates</OsButton>
    </OsCard>)}
    {mode==="lines"&&(rows as Item[]).map((a,i)=><OsCard key={i}>
      <strong>{projectName(a.project_id)} · {a.kind.replaceAll("_"," ")}</strong>
      <p>{a.supplier} · {a.item.sku} · {a.item.description} · {a.item.quantity} {a.item.unit}</p>
      <p>{a.amount===null?"Excluded from purchase costs":a.normalized_quantity+" "+a.unit+" · USD "+a.amount}</p>
    </OsCard>)}
    {mode==="rates"&&<>
      <p>Last 365 days · Quantity-weighted USD line costs exclude document adjustments. Approved benchmarks remain advisory and never change saved estimates or catalog prices.</p>
      {(rows as Rate[]).map(b=><OsCard key={b.snapshot}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><strong>{b.material} · {b.vendor} · {b.sku}</strong>
            <p className="text-xl font-semibold">${b.rate} / {b.unit}</p>
            <p>{b.samples} purchases · Range ${b.low} – ${b.high} · {b.oldest} to {b.latest}</p>
          </div>
          {b.reviewed_at?<strong>Approved benchmark</strong>:b.samples<2?<span>Needs another purchase</span>:props.owner?<OsButton disabled={busy} onClick={()=>void decide("approve_rate",{snapshot:b.snapshot},"Approve this historical benchmark for advisory use?")}>Approve benchmark</OsButton>:<span>Awaiting owner</span>}
        </div>
        <details className="mt-2"><summary>Source evidence</summary>{b.sources.map(([id,n])=><button className="block break-all py-1 underline" key={id+n} onClick={async()=>{
          try{
            const [source]=await rpc<Review[]>("read",{mode:"review",document_id:id});
            if(source){change("queue",source.document_id);setSelected(id);}
          }catch{toast.error("Unable to load evidence.");}
        }}>Line {n} · {id}</button>)}</details>
      </OsCard>)}
    </>}
    <div className="flex items-center justify-end gap-2">
      <OsButton variant="ghost" disabled={!offset} onClick={()=>{setSelected("");setOffset(offset-pages[mode]);}}>Previous</OsButton>
      <span>Page {offset/pages[mode]+1}</span>
      <OsButton variant="ghost" disabled={rows.length<pages[mode]} onClick={()=>{setSelected("");setOffset(offset+pages[mode]);}}>Next</OsButton>
    </div>
  </section>;
}
