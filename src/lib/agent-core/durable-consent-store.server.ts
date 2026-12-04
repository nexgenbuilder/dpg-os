import type {MetadataDatabase} from "./persistence.server";
import type {DurableConsent} from "./durable-authorization";
type Row={connection_id:string;employee_id:string;security_revision:number;scopes:string[];granted_ms:string|number;revoked_ms:string|number|null};
const decode=(r:Row):DurableConsent=>({connectionId:r.connection_id,employeeId:r.employee_id,securityRevision:r.security_revision,scopes:r.scopes,grantedAt:Number(r.granted_ms),revokedAt:r.revoked_ms===null?null:Number(r.revoked_ms)});
const fields="g.connection_id,g.employee_id,g.security_revision,g.scopes,floor(extract(epoch from g.granted_at)*1000) as granted_ms,floor(extract(epoch from g.revoked_at)*1000) as revoked_ms";
/** Trusted server adapter. grant() may only be called after a verified human
 * AAL2 consent action, with allowedScopes derived from reviewed operations
 * and live role intersection, never supplied by an agent. It records consent
 * only; no JWTs, refresh tokens, database privileges or leases are issued. */
export function createDurableConsentStore(db:MetadataDatabase){
 return {
  async grant(input:{employeeId:string;connectionId:string;securityRevision:number;approvedScopes:readonly string[];allowedScopes:readonly string[]}):Promise<boolean>{
   const scopes=[...new Set(input.approvedScopes)].sort();
   if(!Number.isSafeInteger(input.securityRevision)||input.securityRevision<1||!scopes.length||
      scopes.some(s=>!s||!input.allowedScopes.includes(s)))return false;
   return db.transaction(async tx=>{
    const locked=await tx.query<{id:string}>(`select c.id from dpg_agent_private.connections c
     where c.id=$1::uuid and c.employee_id=$2::uuid and c.revision=$3
     and c.status='active' and c.expires_at>now()
     and c.scopes @> $4::text[] and c.scopes <@ $4::text[] for update`,
     [input.connectionId,input.employeeId,input.securityRevision,scopes]);
    if(locked.length!==1)return false;
    const inserted=await tx.query<{connection_id:string}>(`insert into dpg_agent_private.durable_consents
      (connection_id,employee_id,security_revision,scopes)
      values($1::uuid,$2::uuid,$3,$4::text[])
      on conflict(connection_id,security_revision) do nothing returning connection_id`,
      [input.connectionId,input.employeeId,input.securityRevision,scopes]);
    if(inserted.length===1)return true;
    // Safe retry only: never resurrect a revoked grant or alter its scopes.
    const existing=await tx.query<{ok:boolean}>(`select exists(select 1 from dpg_agent_private.durable_consents
     where connection_id=$1::uuid and employee_id=$2::uuid and security_revision=$3 and revoked_at is null
     and scopes @> $4::text[] and scopes <@ $4::text[]) as ok`,
     [input.connectionId,input.employeeId,input.securityRevision,scopes]);
    return existing[0]?.ok===true;
   });
  },
  async findCurrent(connectionId:string,employeeId:string):Promise<DurableConsent|null>{
   const rows=await db.query<Row>(`select ${fields}
    from dpg_agent_private.durable_consents g join dpg_agent_private.connections c
    on c.id=g.connection_id and c.employee_id=g.employee_id and c.revision=g.security_revision
    where g.connection_id=$1::uuid and g.employee_id=$2::uuid and g.revoked_at is null
    and c.status='active' and c.scopes @> g.scopes`,[connectionId,employeeId]);
   return rows[0]?decode(rows[0]):null;
  }
 };
}
