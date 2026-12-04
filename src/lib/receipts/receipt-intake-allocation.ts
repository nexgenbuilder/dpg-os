import type {LineAssignment} from "./receipt-allocation";
export function buildIntakeAssignments(choices:readonly string[],lineCount:number,projectIds:readonly string[]):LineAssignment[]{
 if(lineCount<1||lineCount>200||choices.length!==lineCount)throw Error("Assign every purchase line.");
 const allowed=new Set(projectIds);
 return choices.map((id,line)=>{if(id==="company")return {line,project_id:null};if(!allowed.has(id))throw Error("Choose an available project for every line.");return {line,project_id:id};});
}
export function restoreIntakeChoices(raw:unknown,lineCount:number):string[]{
 if(!Array.isArray(raw)||raw.length!==lineCount)throw Error("Saved assignments do not match receipt lines.");
 const result=Array<string>(lineCount).fill("");
 for(const a of raw){if(!a||!Number.isInteger(a.line)||a.line<0||a.line>=lineCount||result[a.line]||!(a.project_id===null||typeof a.project_id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a.project_id)))throw Error("Invalid saved assignment.");result[a.line]=a.project_id??"company";}
 return result;
}
export function intakeReviewKey(review:unknown,assignments:readonly LineAssignment[],category:string){return JSON.stringify([review,assignments,category.trim()]);}
