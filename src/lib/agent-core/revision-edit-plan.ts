import type { ScopeRow, FactorAppRow } from "../estimating/input";
import type { EstimateCostLineRow } from "../estimating/data";

export const REVISION_FIELDS=["scope_quantity","line_quantity","labor_duration","labor_crew_size","line_unit_cost","allowance_amount"] as const;
export type RevisionChange={kind:typeof REVISION_FIELDS[number];record_id:string;value:number};
export type CatalogReplacement={
 line_id:string;kind:"MATERIAL"|"LABOR"|"SUBCONTRACT";rate_id:string;entity_id:string;
 expected_unit_cost:number;expected_burden_factor:number|null;description:string;
};
export type RevisionSnapshot={
 source_fingerprint:string;
 version:{id:string;status:string;source_version_id:string|null;selling_price:number};
 scopes:ScopeRow[];
 lines:EstimateCostLineRow[];
 factors:FactorAppRow[];
};
export const UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function patchRevision(snapshot:RevisionSnapshot,changes:RevisionChange[],reason:string,replacements:CatalogReplacement[]=[]){
 if(snapshot.version.status!=="DRAFT"||!snapshot.version.source_version_id)throw Error("Choose an editable revision draft.");
 if(!reason.trim()||reason.length>500||changes.length>50||replacements.length>20)throw Error("Invalid revision edit.");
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
 const catalogDetails:{line_id:string;kind:CatalogReplacement["kind"];rate_id:string;entity_id:string;before_description:string;after_description:string;before_unit_cost:number;after_unit_cost:number}[]=[];
 const picked=new Set<string>();
 for(const r of replacements){
  if(![r.line_id,r.rate_id,r.entity_id].every(id=>UUID.test(id))||picked.has(r.line_id)||seen.has("line_unit_cost:"+r.line_id)||
    !["MATERIAL","LABOR","SUBCONTRACT"].includes(r.kind)||!Number.isFinite(r.expected_unit_cost)||r.expected_unit_cost<=0||r.expected_unit_cost>1000000||
    !r.description.trim()||r.description.length>500||
    (r.kind==="LABOR"?(r.expected_burden_factor===null||!Number.isFinite(r.expected_burden_factor)||r.expected_burden_factor<0||r.expected_burden_factor>3):r.expected_burden_factor!==null))
    throw Error("Invalid or conflicting catalog replacement.");
  picked.add(r.line_id);
  const l=lines.find(l=>l.id===r.line_id);
  if(!l||!scopes.some(s=>s.id===l.scope_id&&s.commercial_class!=="EXCLUDED")||l.responsibility!=="DPG"||l.line_type!==r.kind||
    (r.kind==="LABOR"?(l.unit_code!=="HOUR"||Number(l.crew_size)*Number(l.duration)<=0):Number(l.quantity)<=0))throw Error("Choose a matching DPG cost line and unit.");
  catalogDetails.push({line_id:l.id,kind:r.kind,rate_id:r.rate_id,entity_id:r.entity_id,before_description:l.description,after_description:r.description.trim(),before_unit_cost:Number(l.unit_cost),after_unit_cost:r.expected_unit_cost});
  l.description=r.description.trim();l.unit_cost=r.expected_unit_cost;
  if(r.kind==="LABOR")l.burden_factor=r.expected_burden_factor!;
  // Preview uses explicitly reviewed numbers, not a verification assertion.
  // The SQL transaction alone confirms and stores current catalog evidence.
  l.material_id=r.kind==="MATERIAL"?r.entity_id:null;l.vendor_id=null;
  l.labor_class_id=r.kind==="LABOR"?r.entity_id:null;l.subcontractor_id=r.kind==="SUBCONTRACT"?r.entity_id:null;
  l.rate_snapshot={};l.basis="ESTIMATED";l.basis_source_ref="Pending catalog verification";
 }
 return {scopes,lines,factors:snapshot.factors,details,catalogDetails};
}
