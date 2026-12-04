import {ReceiptAllocationPlan} from "./receipt-allocation-plan";
import {useState,useEffect} from "react";
import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {useOsSession} from "@/lib/os-session";
import {useCanWrite} from "@/lib/os-permissions";
import {receiptSchema} from "@/lib/receipts/receipt-review";
import {OsButton,OsTable} from "./os-form";
import {money,OsField} from "./os-ui";

export function PostedReceiptDetails({expenseId}:{expenseId:string}){
 const {data:session}=useOsSession(),permission=useCanWrite("finance");
 const q=useQuery({queryKey:["os-financial-record","receipt",expenseId,session?.userId],enabled:permission.data===true&&!!session?.userId,retry:false,queryFn:async()=>{
  const r=await supabase.from("expense_receipts").select("reviewed,storage_path,created_at,duplicate_acknowledged").eq("expense_id",expenseId).maybeSingle();
  if(r.error)throw Error("Unable to retrieve reviewed receipt. Verify schema and permissions.");
  return r.data?{...r.data,review:receiptSchema.parse(r.data.reviewed)}:null;
 }});
 const [url,setUrl]=useState<string|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
 const open=async()=>{if(!q.data)return;setBusy(true);setError("");try{
   const r=await supabase.storage.from("expense-receipts").download(q.data.storage_path);
   if(r.error||!r.data)throw Error("Original receipt unavailable.");
   setUrl(URL.createObjectURL(r.data));
 }catch(e){setError(e instanceof Error?e.message:"Original receipt unavailable.");}finally{setBusy(false);}};
 if(permission.data!==true)return null;
 if(q.error)return <p className="mt-4 text-sm text-destructive" role="alert">{q.error.message}</p>;
 if(q.isLoading)return <p className="mt-4 text-sm">Loading receipt evidence…</p>;
 if(!q.data)return null;
 const r=q.data.review;
 return <section className="mt-5 space-y-3 border-t pt-4">
 <h3 className="font-medium">Reviewed receipt · {r.receiptNumber??"Number not recorded"}</h3>
 <div className="overflow-x-auto"><OsTable head={["Item","SKU","Quantity","Unit","Unit price","Line total"]}>{r.items.map((i,n)=><tr key={n} className="border-b"><td className="p-2">{i.description}</td><td className="p-2">{i.sku??"—"}</td><td className="p-2">{i.quantity??"—"}</td><td className="p-2">{i.unit??"—"}</td><td className="p-2">{i.unitPrice===null?"—":money(Number(i.unitPrice))}</td><td className="p-2">{i.lineTotal===null?"—":money(Number(i.lineTotal))}</td></tr>)}</OsTable></div>
 <div className="grid gap-2 sm:grid-cols-2">{(["subtotal","tax","discount","otherCharges","total"] as const).map(k=><OsField key={k} label={k==="otherCharges"?"Other charges":k} value={r[k]===null?"Not recorded":money(Number(r[k]))}/>)}</div>
 <OsButton variant="ghost" disabled={busy} onClick={()=>void open()}>{busy?"Loading original…":"View private original"}</OsButton>
 {url&&(q.data.storage_path.endsWith(".pdf")?<a className="text-sm underline" href={url} download="original-receipt.pdf">Save original PDF for review in your PDF viewer</a>:<img src={url} alt="Original saved receipt" className="max-h-[480px] max-w-full object-contain"/>)}
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 {session?.userId&&<ReceiptAllocationPlan expenseId={expenseId} userId={session.userId} receipt={r}/>}
 <p className="text-xs text-muted-foreground">Original and reviewed lines are retained as evidence. The expense amount is counted once; item rows are not additional expenses.</p>
 </section>;
}
