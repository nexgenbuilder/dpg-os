import {createHash,randomBytes,randomUUID} from "node:crypto";
import {validateAuthorizationRequest,type OAuthClient} from "./oauth-policy";
import type {MetadataDatabase,MetadataSql} from "./persistence.server";
export const OAUTH_PENDING_TTL_SECONDS=600;
export type HumanAuthorizationIdentity={employeeId:string;sessionId:string};
type Row={id:string;client_id:string;redirect_uri:string;resource:string;client_state:string;challenge:string;scope:"work.read";employee_id:string|null;session_id:string|null};
const pattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const secretPattern=/^[A-Za-z0-9_-]{43}$/;
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
export function validPendingId(id:unknown):id is string{return typeof id==="string"&&pattern.test(id);}
function reconstruct(r:Row){return new URLSearchParams({client_id:r.client_id,redirect_uri:r.redirect_uri,resource:r.resource,state:r.client_state,code_challenge:r.challenge,scope:r.scope,response_type:"code",code_challenge_method:"S256"});}
type Options={
 clients:readonly OAuthClient[];resource:string;
 /** Atomically stores authorization code using this transaction, never a separate commit. */
 approve:(tx:MetadataSql,params:URLSearchParams,employeeId:string)=>Promise<{code:string;redirectUri:string;state:string}|null>;
};
export function createPendingAuthorizationStore(db:MetadataDatabase,options:Options){
 async function lock(tx:MetadataSql,id:string,browserSecret:string){
  if(!validPendingId(id)||!secretPattern.test(browserSecret))return null;
  const rows=await tx.query<Row>(`select id,client_id,redirect_uri,resource,client_state,challenge,scope,employee_id,session_id
   from dpg_agent_private.oauth_pending_authorizations
   where id=$1::uuid and browser_digest=$2 and decision is null and expires_at>clock_timestamp() for update`,[id,digest(browserSecret)]);
  const row=rows[0];
  if(!row||!validateAuthorizationRequest(reconstruct(row),options.clients,options.resource))return null;
  return row;
 }
 const same=(r:Row,h:HumanAuthorizationIdentity)=>r.employee_id===h.employeeId&&r.session_id===h.sessionId;
 const validHuman=(h:HumanAuthorizationIdentity)=>pattern.test(h.employeeId)&&pattern.test(h.sessionId);
 return {
  async begin(params:URLSearchParams){
   const request=validateAuthorizationRequest(params,options.clients,options.resource);
   if(!request||request.clientId.length>512||request.redirectUri.length>2048||request.resource.length>2048)return null;
   const id=randomUUID(),browserSecret=randomBytes(32).toString("base64url");
   const rows=await db.query<{id:string}>(`insert into dpg_agent_private.oauth_pending_authorizations
    (id,browser_digest,client_id,redirect_uri,resource,client_state,challenge,scope,expires_at)
    values($1::uuid,$2,$3,$4,$5,$6,$7,$8,statement_timestamp()+interval '10 minutes') returning id`,
    [id,digest(browserSecret),request.clientId,request.redirectUri,request.resource,request.state,request.challenge,request.scope]);
   if(rows.length!==1)throw Error("Pending authorization unavailable");
   return {id,browserSecret};
  },
  /** Caller has authenticated employee and active session. Bind on first review. */
  async review(id:string,browserSecret:string,human:HumanAuthorizationIdentity){
   if(!validHuman(human))return null;
   return db.transaction(async tx=>{
    const row=await lock(tx,id,browserSecret);
    if(!row||(row.employee_id!==null&&!same(row,human)))return null;
    if(row.employee_id===null){
     const updated=await tx.query<{id:string}>(`update dpg_agent_private.oauth_pending_authorizations
      set employee_id=$2::uuid,session_id=$3::uuid where id=$1::uuid and employee_id is null and decision is null
      and expires_at>clock_timestamp() returning id`,[id,human.employeeId,human.sessionId]);
     if(updated.length!==1)return null;
    }
    return {clientId:row.client_id,redirectUri:row.redirect_uri,resource:row.resource,scope:row.scope};
   });
  },
  /** Caller must independently verify fresh MFA before either decision.
   * No request-supplied redirect, state, employee or scopes are accepted. */
  async decide(id:string,browserSecret:string,human:HumanAuthorizationIdentity,decision:"approved"|"denied"){
   if(!validHuman(human)||(decision!=="approved"&&decision!=="denied"))return null;
   return db.transaction(async tx=>{
    const row=await lock(tx,id,browserSecret);
    if(!row||!same(row,human))return null;
    const callback=new URL(row.redirect_uri);
    if(decision==="approved"){
     const issued=await options.approve(tx,reconstruct(row),human.employeeId);
     if(!issued||issued.redirectUri!==row.redirect_uri||issued.state!==row.client_state||!secretPattern.test(issued.code))throw Error("Code issuance failed");
     callback.searchParams.set("code",issued.code);
    }else callback.searchParams.set("error","access_denied");
    callback.searchParams.set("state",row.client_state);
    const updated=await tx.query<{id:string}>(`update dpg_agent_private.oauth_pending_authorizations set decision=$2,decided_at=clock_timestamp()
     where id=$1::uuid and decision is null and expires_at>clock_timestamp() returning id`,[id,decision]);
    if(updated.length!==1)throw Error("Authorization decision expired");
    return {redirectTo:callback.toString()};
   });
  }
 };
}
