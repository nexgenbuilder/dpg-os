import {createHash,randomBytes,randomUUID} from "node:crypto";
import {matchCredentialDigest} from "./credentials.server";
import {evaluateDurableConsent,type CurrentEmployee,type DurableAccessLease} from "./durable-authorization";
import type {MetadataDatabase,MetadataSql} from "./persistence.server";
type Kind="refresh"|"access";
const digest=(token:string)=>createHash("sha256").update(token).digest("hex");
function parse(token:unknown,kind:Kind){
 if(typeof token!=="string"||token.length>110)return null;
 const m=/^dpg_(refresh|access)_v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/.exec(token);
 return m&&m[1]===kind?{id:m[2]!,digest:digest(token)}:null;
}
function pair(){
 const id=randomUUID();
 const refreshToken="dpg_refresh_v1."+id+"."+randomBytes(32).toString("base64url");
 const accessToken="dpg_access_v1."+id+"."+randomBytes(32).toString("base64url");
 return {id,refreshToken,accessToken,refreshDigest:digest(refreshToken),accessDigest:digest(accessToken)};
}
type State={id:string;employee_id:string;revision:number;status:"active"|"suspended"|"revoked";connection_scopes:string[];consent_scopes:string[];granted_ms:string|number;now_ms:string|number};
type Credential={id:string;connection_id:string;security_revision:number;generation:number;refresh_digest:string;access_digest:string;access_ms:string|number;consumed_at:string|Date|null;revoked_at:string|Date|null};
type Lookup=(tx:MetadataSql,employeeId:string)=>Promise<CurrentEmployee|null>;
type OAuthBinding={clientId:string;resource:string;redirectUris?:readonly string[]};
type Issued={accessToken:string;refreshToken:string;expiresAt:number;generation:number;lease:DurableAccessLease};
const credentialFields="id,connection_id,security_revision,generation,refresh_digest,access_digest,floor(extract(epoch from access_expires_at)*1000) as access_ms,consumed_at,revoked_at";
/** Staging-only adapter. The caller must enforce authenticated human issuance,
 * reviewed scope lookup and deployment gates. No business token issuer, public
 * endpoint, OAuth server, or direct database access is provided by these keys. */
export function createRenewableCredentialStore(db:MetadataDatabase,lookup:Lookup){
 async function lockState(tx:MetadataSql,connectionId:string,revision:number){
  const rows=await tx.query<State>(`select c.id,c.employee_id,c.revision,c.status,c.scopes as connection_scopes,g.scopes as consent_scopes,
   floor(extract(epoch from g.granted_at)*1000) as granted_ms,
   floor(extract(epoch from clock_timestamp())*1000) as now_ms
   from dpg_agent_private.connections c join dpg_agent_private.durable_consents g
   on g.connection_id=c.id and g.employee_id=c.employee_id and g.security_revision=c.revision
   where c.id=$1::uuid and c.revision=$2 and c.status='active' and g.revoked_at is null for update of c`,[connectionId,revision]);
  return rows[0]??null;
 }
 async function lease(tx:MetadataSql,s:State){
  const employee=await lookup(tx,s.employee_id);
  if(!employee)return null;
  // Database time after the connection lock and employee lookup.
  const clock=await tx.query<{ms:string|number}>("select floor(extract(epoch from clock_timestamp())*1000) as ms",[]);
  const now=Number(clock[0]?.ms);
  return evaluateDurableConsent({connectionId:s.id,employeeId:s.employee_id,securityRevision:s.revision,scopes:s.consent_scopes,grantedAt:Number(s.granted_ms),revokedAt:null},
   {id:s.id,employeeId:s.employee_id,revision:s.revision,status:s.status,scopes:s.connection_scopes},employee,now);
 }
 async function read(tx:MetadataSql,id:string){
  const rows=await tx.query<Credential>(`select ${credentialFields} from dpg_agent_private.renewable_credentials where id=$1::uuid`,[id]);
  return rows[0]??null;
 }
 /** The consumed code permanently binds this connection to its OAuth
  * client/resource. Manual credentials have no binding; they cannot be
  * substituted into the future OAuth resource path, or vice versa. */
 async function bindingAllows(tx:MetadataSql,connectionId:string,resource?:string,clientId?:string,redirectUris?:readonly string[]){
  const rows=await tx.query<{client_id:string;resource:string;redirect_uri:string}>(`select client_id,resource,redirect_uri from dpg_agent_private.oauth_authorization_codes
   where connection_id=$1::uuid and consumed_at is not null`,[connectionId]);
  const row=rows[0];
  return row?typeof resource==="string"&&resource===row.resource&&(clientId===undefined||clientId===row.client_id)&&(!redirectUris||redirectUris.includes(row.redirect_uri))
   :resource===undefined&&clientId===undefined;
 }
 async function issue(tx:MetadataSql,grant:DurableAccessLease,generation:number):Promise<Issued>{
  const next=pair();
  const inserted=await tx.query<{id:string}>(`insert into dpg_agent_private.renewable_credentials
   (id,connection_id,security_revision,generation,refresh_digest,access_digest,access_expires_at)
   values($1::uuid,$2::uuid,$3,$4,$5,$6,$7::timestamptz) returning id`,
   [next.id,grant.connectionId,grant.securityRevision,generation,next.refreshDigest,next.accessDigest,new Date(grant.expiresAt).toISOString()]);
  if(inserted.length!==1)throw new Error("Credential issuance failed");
  return {accessToken:next.accessToken,refreshToken:next.refreshToken,expiresAt:grant.expiresAt,generation,lease:grant};
 }
 return {
  /** Call only after fresh MFA and explicit human consent. One family per revision. */
  async provision(employeeId:string,connectionId:string,revision:number){
   if(!Number.isSafeInteger(revision)||revision<1)return null;
   return db.transaction(async tx=>{
    const state=await lockState(tx,connectionId,revision);
    if(!state||state.employee_id!==employeeId)return null;
    const existing=await tx.query<{id:string}>(`select id from dpg_agent_private.renewable_credentials where connection_id=$1::uuid and security_revision=$2 limit 1`,[connectionId,revision]);
    if(existing.length)return null;
    const grant=await lease(tx,state);
    return grant?issue(tx,grant,1):null;
   });
  },
  /** Strict single-use refresh. A valid replay revokes this security revision's
   * entire family. Lost responses/concurrent refreshes require human reconnect;
   * clients must serialize refresh and save replacement secrets atomically. */
  async refresh(token:unknown,binding?:OAuthBinding):Promise<Issued|null>{
   if(binding&&(!binding.clientId||!binding.resource))return null;
   const parsed=parse(token,"refresh");
   if(!parsed)return null;
   return db.transaction(async tx=>{
    const initial=await read(tx,parsed.id);
    if(!initial||!matchCredentialDigest(parsed.digest,initial.refresh_digest))return null;
    const state=await lockState(tx,initial.connection_id,initial.security_revision);
    if(!state)return null;
    const current=await read(tx,parsed.id);
    if(!current||!matchCredentialDigest(parsed.digest,current.refresh_digest)||current.revoked_at!==null)return null;
    if(!await bindingAllows(tx,state.id,binding?.resource,binding?.clientId,binding?.redirectUris))return null;
    if(current.consumed_at!==null){
     await tx.query(`update dpg_agent_private.renewable_credentials set revoked_at=greatest(created_at,clock_timestamp())
      where connection_id=$1::uuid and security_revision=$2 and revoked_at is null returning id`,[state.id,state.revision]);
     return null;
    }
    const grant=await lease(tx,state);
    if(!grant||current.generation>=2147483647)return null;
    const consumed=await tx.query<{id:string}>(`update dpg_agent_private.renewable_credentials set consumed_at=greatest(created_at,clock_timestamp())
     where id=$1::uuid and consumed_at is null and revoked_at is null returning id`,[current.id]);
    if(consumed.length!==1)throw new Error("Credential changed");
    return issue(tx,grant,current.generation+1);
   });
  },
  /** Authenticate access and recompute scope ceiling; never return refresh
   * secrets, nor treat this lease as a Supabase JWT or human session. */
  async authenticate(token:unknown,resource?:string):Promise<DurableAccessLease|null>{
   const parsed=parse(token,"access");
   if(!parsed)return null;
   return db.transaction(async tx=>{
    const initial=await read(tx,parsed.id);
    if(!initial||!matchCredentialDigest(parsed.digest,initial.access_digest))return null;
    const state=await lockState(tx,initial.connection_id,initial.security_revision);
    if(!state)return null;
    const current=await read(tx,parsed.id);
    if(!current||current.consumed_at!==null||current.revoked_at!==null||!matchCredentialDigest(parsed.digest,current.access_digest))return null;
    if(!await bindingAllows(tx,state.id,resource))return null;
    const grant=await lease(tx,state),expiresAt=Number(current.access_ms);
    if(!grant||!Number.isSafeInteger(expiresAt)||expiresAt<=grant.issuedAt)return null;
    return {...grant,expiresAt:Math.min(grant.expiresAt,expiresAt)};
   });
  }
 };
}
