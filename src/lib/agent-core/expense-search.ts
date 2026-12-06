import {shiftWorkDate} from "../workforce-week.ts";

export type ExpenseSearch={
 start_date:string;end_date:string;query:string;approval_status:"all"|"approved"|"pending_approval"|"rejected";
 attribution:"all"|"project"|"overhead";project_id:string|null;receipt:"all"|"reviewed"|"missing_reference";offset:number;
};
export function normalizeExpenseSearch(input:ExpenseSearch):ExpenseSearch{
 const start_date=shiftWorkDate(input.start_date,0),end_date=shiftWorkDate(input.end_date,0);
 if(end_date<start_date||end_date>shiftWorkDate(start_date,365))throw Error("Choose a 1–366 day expense date range.");
 if(typeof input.query!=="string"||input.query.trim().length>150||!["all","approved","pending_approval","rejected"].includes(input.approval_status)||!["all","project","overhead"].includes(input.attribution)||!["all","reviewed","missing_reference"].includes(input.receipt)||!Number.isInteger(input.offset)||input.offset<0||input.offset>100000)throw Error("Invalid expense search.");
 if(input.attribution==="project"?typeof input.project_id!=="string"||!(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.project_id)):input.project_id!==null)throw Error("Select one project only for project attribution.");
 return {...input,start_date,end_date,query:input.query.trim(),project_id:input.project_id?.toLowerCase()??null};
}
