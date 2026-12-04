export type DraftStatus="missing_original"|"awaiting_extraction"|"needs_review"|"awaiting_confirmation";
export type DraftSummary={id:string;employee_id:string;employee_name:string;employee_active:boolean;created_at:string;updated_at:string;original_retained:boolean;blank:boolean;review_issue:boolean;attribution_chosen:boolean;attempts:number};
export function draftStatus(d:DraftSummary):DraftStatus{
 if(!d.original_retained)return "missing_original";
 if(d.blank)return "awaiting_extraction";
 if(d.review_issue||!d.attribution_chosen)return "needs_review";
 return "awaiting_confirmation";
}
export function summarizeDrafts(rows:readonly DraftSummary[]){
 const seen=new Set<string>();const counts:Record<DraftStatus,number>={missing_original:0,awaiting_extraction:0,needs_review:0,awaiting_confirmation:0};
 let attributionPending=0,inactiveOwners=0;
 for(const d of rows){if(seen.has(d.id))throw Error("Duplicate draft metadata; refresh.");seen.add(d.id);counts[draftStatus(d)]++;if(!d.attribution_chosen)attributionPending++;if(!d.employee_active)inactiveOwners++;}
 return {total:rows.length,counts,attributionPending,inactiveOwners};
}
export function validReceiptActivityRange(start:string,end:string){
 const parse=(s:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;const d=new Date(s+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?d.getTime():NaN;};
 const n=(parse(end)-parse(start))/86400000+1;return Number.isInteger(n)&&n>=1&&n<=31;
}
