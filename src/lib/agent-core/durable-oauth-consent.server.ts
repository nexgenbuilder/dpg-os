import {createDurableOAuthExchange} from "./durable-oauth.server";
import {createPendingAuthorizationStore} from "./oauth-pending.server";
import {createOAuthConsentHandler} from "./oauth-consent-http.server";
import {createPlatformSessionVerifier} from "./platform-session.server";
import {readAssistantContext} from "../assistant/context.server";
import {readDelegationClaims} from "./delegation-crypto.server";
import {recognizedRoles,hasEmployeeOperation} from "./employee-packs";
import type {MetadataDatabase} from "./persistence.server";
/** Intentionally not mounted. Only compose after complete OAuth acceptance. */
export function createDurableOAuthConsent(input:Parameters<typeof createDurableOAuthExchange>[0]&{origin:string}){
 const verifier=createPlatformSessionVerifier(input.db,input.ownerId,input.teamMode);
 const store=createPendingAuthorizationStore(input.db,{clients:input.clients,resource:input.resource,approve:async(tx,params,employeeId)=>{
  const scoped:MetadataDatabase={query:(statement,parameters)=>tx.query(statement,parameters),transaction:run=>run(tx)};
  return createDurableOAuthExchange({...input,db:scoped}).approve(params,employeeId);
 }});
 return createOAuthConsentHandler({origin:input.origin,allowRequest:input.allowRequest,store,authenticateHuman:async(request,requireMfa)=>{
  if(!input.teamMode||!input.reviewedTools.includes("my_work_summary"))return null;
  const header=request.headers.get("authorization")??"";
  if(!/^Bearer [^\s]+$/.test(header))return null;
  const claims=readDelegationClaims(header.slice(7));
  if(!claims||claims.expiresAt<=Date.now())return null;
  let ctx;try{ctx=await readAssistantContext(request);}catch{return null;}
  if(ctx.userId!==claims.employeeId||!await verifier.isSessionActive(ctx.userId,claims.sessionId))return null;
  const employee=await verifier.employeeLookup(ctx.userId);
  if(!employee?.active||!hasEmployeeOperation(recognizedRoles(ctx.roles).filter(r=>employee.roles.includes(r)),"my_work_summary"))return null;
  if(requireMfa&&!await verifier.verifyHumanMutation(request,ctx.userId,claims.sessionId))return null;
  return {employeeId:ctx.userId,sessionId:claims.sessionId};
 }});
}
