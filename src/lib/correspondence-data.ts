import type {BusinessOperationContext} from "./agent-core/context.server";
import {loadCommunicationHistory} from "./communication-intelligence-data";
import {correspondenceStarter,type CorrespondencePurpose} from "./correspondence";
import type {RecordType} from "./communication-intelligence";
type Db=BusinessOperationContext["supabase"];
/** Context is advisory; never automatically copies saved notes into a customer message. */
export async function prepareCorrespondence(db:Db,type:RecordType,id:string,purpose:CorrespondencePurpose,verifiedId?:string){
 const history=await loadCommunicationHistory(db,type,id,verifiedId);
 const starter=correspondenceStarter(history.target,purpose);
 const evidence=history.history.items.filter(r=>r.source==="communication"&&r.status==="LOGGED"&&["INBOUND","OUTBOUND"].includes(r.direction??"")).slice(0,8);
 let recordFacts:Record<string,unknown>={};
 if(type==="project"){
  const r=await db.from("projects").select("status,progress,current_phase,target_completion,updated_at").eq("id",id).maybeSingle();
  if(r.error||!r.data)throw Error("Project changed or unavailable.");
  recordFacts=r.data;
 }else if(type==="opportunity"){
  const r=await db.from("opportunities").select("stage,proposal_sent_at,next_action,next_action_at,updated_at").eq("id",id).maybeSingle();
  if(r.error||!r.data)throw Error("Opportunity changed or unavailable.");
  recordFacts=r.data;
 }else if(type==="lead"){
  const r=await db.from("leads").select("status,last_contact_at,next_action,next_action_at,updated_at").eq("id",id).maybeSingle();
  if(r.error||!r.data)throw Error("Lead changed or unavailable.");
  recordFacts=r.data;
 }
 return {...starter,recordFacts,recordedCorrespondence:evidence,historyTruncated:history.history.truncated,conflictingLinks:history.conflictingContactLinks,notice:"Editable starting point only. Evidence is for employee review; never automatically disclose internal notes, prices, or promises. No message has been saved or sent."};
}
