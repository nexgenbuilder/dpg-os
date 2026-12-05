import type { ScopeRow, FactorAppRow } from "../estimating/input";
import type { EstimateCostLineRow } from "../estimating/data";

export const REVISION_FIELDS=["scope_quantity","line_quantity","labor_duration","labor_crew_size","line_unit_cost","allowance_amount"] as const;
export type RevisionChange={kind:typeof REVISION_FIELDS[number];record_id:string;value:number};
export type RevisionSnapshot={
 source_fingerprint:string;
 version:{id:string;status:string;source_version_id:string|null;selling_price:number};
 scopes:ScopeRow[];
 lines:EstimateCostLineRow[];
 factors:FactorAppRow[];
};
export const UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function patchRevision(snapshot:RevisionSnapshot,changes:RevisionChange[],reason:string){
 if(snapshot.version.status!=="DRAFT"||!snapshot.version.source_version_id)throw Error("Choose an editable revision draft.");
 if(!reason.trim()||reason.length>500||changes.length>50)throw Error("Invalid revision edit.");
 const scopes=snapshot.scopes.map(s=>({...s})),lines=snapshot.lines.map(l=>({...l}));
 const seen=new Set<string>();
 const details:{kind:RevisionChange["kind"];record_id:string;before:number;after:number}[]=[];
 for(const c of changes){
  const k=c.kind+":"+c.record_id;
  const max=c.kind==="labor_crew_size"?100:c.kind==="labor_duration"?10000:["line_unit_cost","allowance_amount"].includes(c.kind)?1000000:100000;
  if(!REVISION_FIELDS.includes(c.kind)||!UUID.test(c.record_id)||seen.has(k)||!Number.isFinite(c.value)||c.value<=0||c.value>max||(c.kind==="labor_crew_size"&&!Number.isInteger(c.value)))throw Error("Invalid or duplicate edit.");
  seen.add(k);
  if(c.kind==="scope_quantity"){
   const s=scopes.find(s=>s.id===c.record_id);
   if(!s)throw Error("Scope outside revision.");
   details.push({kind:c.kind,record_id:c.record_id,before:Number(s.quantity),after:c.value});
   s.quantity=c.value;continue;
  }
  const l=lines.find(l=>l.id===c.record_id);
  if(!l||!scopes.some(s=>s.id===l.scope_id)||l.responsibility!=="DPG")throw Error("Choose a DPG cost line in this revision.");
  if(c.kind==="line_quantity"&&["LABOR","ALLOWANCE"].includes(l.line_type))throw Error("Use the labor or allowance fields.");
  if((c.kind==="labor_duration"||c.kind==="labor_crew_size")&&(l.line_type!=="LABOR"||l.unit_code!=="HOUR"))throw Error("Choose an hourly labor line.");
  if(c.kind==="allowance_amount"&&l.line_type!=="ALLOWANCE")throw Error("Choose an allowance line.");
  if(c.kind==="line_unit_cost"&&l.line_type==="ALLOWANCE")throw Error("Use allowance amount.");
  const field=c.kind==="line_quantity"?"quantity":c.kind==="labor_duration"?"duration":c.kind==="labor_crew_size"?"crew_size":c.kind==="line_unit_cost"?"unit_cost":"allowance_amount";
  details.push({kind:c.kind,record_id:c.record_id,before:Number(l[field]),after:c.value});
  l[field]=c.value;
  if(c.kind==="line_unit_cost"||c.kind==="allowance_amount"){
   l.basis="ESTIMATED";l.basis_source_ref=("Agent revision: "+reason.trim()).slice(0,500);l.rate_snapshot={};
  }else if(l.basis==="VERIFIED")l.basis="ESTIMATED";
 }
 return {scopes,lines,factors:snapshot.factors,details};
}
