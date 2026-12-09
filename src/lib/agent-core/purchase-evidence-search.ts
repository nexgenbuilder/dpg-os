import {shiftWorkDate} from "../workforce-week.ts";
export type PurchaseEvidenceSearch={start_date:string;end_date:string;query:string;vendor:string;unit:string;offset:number};
export function normalizePurchaseEvidenceSearch(input:PurchaseEvidenceSearch):PurchaseEvidenceSearch{
 const start_date=shiftWorkDate(input.start_date,0),end_date=shiftWorkDate(input.end_date,0);
 if(end_date<start_date||end_date>shiftWorkDate(start_date,365))throw Error("Choose a 1–366 day purchase date range.");
 const query=input.query.trim(),vendor=input.vendor.trim(),unit=input.unit.trim();
 if(query.length<2||query.length>150||vendor.length>150||unit.length>100||!Number.isInteger(input.offset)||input.offset<0||input.offset>100000)throw Error("Invalid purchase evidence search.");
 return {...input,start_date,end_date,query,vendor,unit};
}
