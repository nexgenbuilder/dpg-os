import {createHash} from "node:crypto";
import {createAuthorizationCode,matchesAuthorizationCode,validateAuthorizationRequest,type CodeRecord,type OAuthClient} from "./oauth-policy";
import type {MetadataDatabase,MetadataSql} from "./persistence.server";
type CodeRow={digest:string;employee_id:string;client_id:string;redirect_uri:string;resource:string;challenge:string;scope:"work.read";expires_ms:string|number;consumed_ms:string|number|null;connection_id:string|null};
export type OAuthIssued={connectionId:string;accessToken:string;refreshToken:string;expiresAt:number;generation:number};
type Options={
 clients:readonly OAuthClient[];
 resource:string;
 /** Must create a NEW durable-only connection, consent and credential pair
  * inside the supplied transaction. Never commit independently or return
  * a previously issued secret. No external network/side effect here. */
 issue:(tx:MetadataSql,employeeId:string,clientId:string)=>Promise<OAuthIssued|null>;
};
const record=(r:CodeRow):CodeRecord=>({digest:r.digest,employeeId:r.employee_id,clientId:r.client_id,redirectUri:r.redirect_uri,resource:r.resource,challenge:r.challenge,scope:r.scope,expiresAt:Number(r.expires_ms),consumedAt:r.consumed_ms===null?null:Number(r.consumed_ms)});
async function databaseClock(tx:MetadataSql){
 const rows=await tx.query<{ms:string|number}>("select floor(extract(epoch from clock_timestamp())*1000) as ms",[]);
 const now=Number(rows[0]?.ms);
 if(!Number.isSafeInteger(now)||now<0)throw Error("Database clock unavailable");
 return now;
}
/** Server-only. Not a browser session or public OAuth endpoint.
 * approve() requires the caller to verify fresh human MFA, CSRF and explicit
 * consent for the exact authorization request before calling it. */
export function createOAuthCodeStore(db:MetadataDatabase,options:Options){
 return {
  async approve(params:URLSearchParams,verifiedEmployeeId:string){
   const request=validateAuthorizationRequest(params,options.clients,options.resource);
   if(!request||request.clientId.length>512||request.redirectUri.length>2048||request.resource.length>2048||!verifiedEmployeeId)return null;
   return db.transaction(async tx=>{
    const now=await databaseClock(tx);
    const {code,record:g}=createAuthorizationCode(request,verifiedEmployeeId,now);
    const rows=await tx.query<{digest:string}>(`insert into dpg_agent_private.oauth_authorization_codes
     (digest,employee_id,client_id,redirect_uri,resource,challenge,scope,created_at,expires_at)
     values($1,$2::uuid,$3,$4,$5,$6,$7,$8::timestamptz,$9::timestamptz) returning digest`,
     [g.digest,g.employeeId,g.clientId,g.redirectUri,g.resource,g.challenge,g.scope,new Date(now).toISOString(),new Date(g.expiresAt).toISOString()]);
    if(rows.length!==1)throw Error("Authorization code storage failed");
    return {code,redirectUri:request.redirectUri,state:request.state};
   });
  },
  async exchange(params:URLSearchParams):Promise<OAuthIssued|null>{
   const code=params.get("code");
   if(!code||! /^[A-Za-z0-9_-]{43}$/.test(code))return null;
   const digest=createHash("sha256").update(code).digest("hex");
   return db.transaction(async tx=>{
    const selectCode=`select digest,employee_id,client_id,redirect_uri,resource,challenge,scope,connection_id,
     floor(extract(epoch from expires_at)*1000) as expires_ms,floor(extract(epoch from consumed_at)*1000) as consumed_ms
     from dpg_agent_private.oauth_authorization_codes where digest=$1`;
    const [pending]=await tx.query<CodeRow>(selectCode+" for update",[digest]);
    // UPDATE RLS hides consumed codes from locking reads. Their final binding is
    // immutable and remains SELECT-visible for verification of a genuine replay.
    const row=pending ?? (await tx.query<CodeRow>(selectCode+" and consumed_at is not null",[digest]))[0];
    if(!row)return null;
    const g=record(row),now=await databaseClock(tx);
    if(g.resource!==options.resource||!options.clients.some(c=>c.id===g.clientId&&c.redirectUris.includes(g.redirectUri)))return null;
    // A wrong verifier/client/redirect never revokes another client's grant.
    if(!matchesAuthorizationCode({...g,consumedAt:null},params,now))return null;
    if(g.consumedAt!==null){
     // Verified replay inside the code validity window invalidates the entire
     // issued family through the existing connection/consent revision guard.
     if(row.connection_id)await tx.query(`update dpg_agent_private.connections set status='revoked',revision=revision+1
      where id=$1::uuid and employee_id=$2::uuid and status<>'revoked' returning id`,[row.connection_id,g.employeeId]);
     return null;
    }
    const issued=await options.issue(tx,g.employeeId,g.clientId);
    if(!issued)throw Error("Employee authorization or issuance unavailable");
    // The code is consumed only when a new active, exact employee consent
    // and initial renewable generation exist inside this transaction.
    const bound=await tx.query<{digest:string}>(`update dpg_agent_private.oauth_authorization_codes a
     set consumed_at=clock_timestamp(),connection_id=$2::uuid
     where a.digest=$1 and a.consumed_at is null and a.expires_at>clock_timestamp()
     and exists(select 1 from dpg_agent_private.connections c
      join dpg_agent_private.durable_consents d on d.connection_id=c.id and d.employee_id=c.employee_id and d.security_revision=c.revision
      join dpg_agent_private.renewable_credentials k on k.connection_id=c.id and k.security_revision=c.revision
      where c.id=$2::uuid and c.employee_id=a.employee_id and c.status='active' and c.revision=1
      and d.revoked_at is null and d.scopes=ARRAY['work.read'] and k.generation=1 and k.revoked_at is null and k.consumed_at is null)
     returning a.digest`,[digest,issued.connectionId]);
    if(bound.length!==1)throw Error("Authorization code exchange failed");
    return issued;
   });
  }
 };
}
