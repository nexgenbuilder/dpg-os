import {constructionDate} from "./construction-brief";
import {isCalendarDate} from "./construction-planning";
export const FIELD_REPORT_TYPE="FIELD_REPORT_V1";
export const HANDOFF_PREFIX="Field report: ";
export type FieldReportInput={reportDate:string;workPerformed:string;blockers:string;nextSteps:string;observedProgress:string};
export type FieldReport={reportDate:string;workPerformed:string;blockers:string;nextSteps:string;observedProgress:number|null};
export function validateFieldReport(input:FieldReportInput,now:Date){
  if(!isCalendarDate(input.reportDate)||input.reportDate>constructionDate(now))throw Error("Choose a valid report date no later than today in Pacific time.");
  const workPerformed=input.workPerformed.trim(),blockers=input.blockers.trim(),nextSteps=input.nextSteps.trim();
  if(!workPerformed||[workPerformed,blockers,nextSteps].some(s=>s.length>2000))throw Error("Describe work performed; each note must be at most 2,000 characters.");
  const observedProgress=input.observedProgress.trim()===""?null:Number(input.observedProgress);
  if(observedProgress!==null&&(!Number.isInteger(observedProgress)||observedProgress<0||observedProgress>100))throw Error("Observed progress must be a whole percentage between 0 and 100, or blank.");
  return {reportDate:input.reportDate,workPerformed,blockers,nextSteps,observedProgress};
}
export function fieldReportFromMetadata(value:unknown):FieldReport|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(v["version"]!==1||typeof v["reportDate"]!=="string"||!isCalendarDate(v["reportDate"])||typeof v["workPerformed"]!=="string"||!v["workPerformed"].trim()||typeof v["blockers"]!=="string"||typeof v["nextSteps"]!=="string")return null;
  if([v["workPerformed"],v["blockers"],v["nextSteps"]].some(s=>s.length>2000))return null;
  const n=v["observedProgress"];
  if(n!==null&&(typeof n!=="number"||!Number.isInteger(n)||n<0||n>100))return null;
  return {reportDate:v["reportDate"],workPerformed:v["workPerformed"],blockers:v["blockers"],nextSteps:v["nextSteps"],observedProgress:n};
}
type Activity={id:string;actor_id:string|null;created_at:string;metadata:unknown};
type Staff={id:string;full_name:string;is_active:boolean};
export function summarizeFieldReports(rows:Activity[],staff:Staff[]){
  const names=new Map(staff.map(p=>[p.id,p]));
  const reports=rows.flatMap(r=>{
    const report=fieldReportFromMetadata(r.metadata);
    if(!report)return [];
    const author=r.actor_id?names.get(r.actor_id):undefined;
    return [{id:r.id,recordedActorId:r.actor_id,recordedAuthor:author?.full_name??null,authorActive:author?.is_active??null,createdAt:r.created_at,...report}];
  }).sort((a,b)=>b.reportDate.localeCompare(a.reportDate)||b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
  return {recordedReports:reports.length,invalidRecords:rows.length-reports.length,reports:reports.slice(0,20),truncated:reports.length>20,note:"Employee-entered observations, not verified project completion. Blank blockers means no note recorded. Recorded author is activity attribution, not a signed identity proof."};
}
export type HandoffInput={title:string;description:string;assignedTo:string;priority:string;dueAt:string};
export function validateHandoff(input:HandoffInput,now:Date){
  const title=input.title.trim(),description=input.description.trim();
  if(!title||title.length>200||description.length>1500)throw Error("Enter a title (up to 200 characters) and a note (up to 1,500 characters).");
  if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.assignedTo))throw Error("Select an active employee.");
  const priority=input.priority;
  if(priority!=="LOW"&&priority!=="MEDIUM"&&priority!=="HIGH"&&priority!=="URGENT")throw Error("Choose a priority.");
  const time=Date.parse(input.dueAt);
  if(!/T.*(?:Z|[+-]\d\d:\d\d)$/.test(input.dueAt)||!Number.isFinite(time)||time<=now.getTime())throw Error("Choose a future deadline with an explicit time zone.");
  return {title,description,assignedTo:input.assignedTo,priority,dueAt:new Date(time).toISOString()} as const;
}
