import {readDurableStatuses,type OAuthStatusConfig} from "./durable-status.server";
import type {MetadataDatabase,MetadataSql} from "./persistence.server";
import type {CompanyAgentOverview} from "./agent-center-contract";
type Actor={employeeId:string;sessionId:string};
type Row={id:string;employee_id:string;label:string;provider:string;scopes:string[];status:"active"|"suspended"|"revoked";revision:number;expires_ms:string|number;delegation_ms:string|number|null;first_ms:string|number|null;last_ms:string|number|null;credential_ms:string|number|null};
type AuditRow={id:string|number;actor_id:string;employee_id:string;connection_id:string;reason:string;created_at:string|Date};
const ms=(v:string|number|null)=>v===null?null:Number(v);
/** Only call from the human Agent Center after authenticated owner and, for
 * mutation, AAL2 verification. The metadata runtime is a trusted server
 * boundary, not a client-facing SQL endpoint. Single-company deployment. */
export function createCompanyAgentAdmin(db:MetadataDatabase,pinnedOwnerId:string,oauth?:OAuthStatusConfig){
 async function authorized(tx:MetadataSql,actor:Actor){
  if(actor.employeeId!==pinnedOwnerId)return false;
  const result=await tx.query<{ok:boolean}>(`select exists(
   select 1 from dpg_agent_private.pilot_owner o
   join auth.users u on u.id=o.employee_id
   join public.profiles p on p.id=u.id and p.is_active
   join public.user_roles r on r.user_id=u.id and r.role::text='owner_admin'
   join auth.sessions s on s.user_id=u.id
   where u.id=$1::uuid and s.id=$2::uuid
   and u.deleted_at is null and not coalesce(u.is_anonymous,false)
   and (u.banned_until is null or u.banned_until<=now())
   and s.created_at between now()-interval '15 minutes' and now()
   and (s.not_after is null or s.not_after>now())) as ok`,[actor.employeeId,actor.sessionId]);
  return result[0]?.ok===true;
 }
 return {
  async overview(actor:Actor):Promise<CompanyAgentOverview|null>{
   return db.transaction(async tx=>{
    if(!await authorized(tx,actor))return null;
    const rows=await tx.query<Row>(`select c.id,c.employee_id,c.label,c.provider,c.scopes,c.status,c.revision,
     extract(epoch from c.expires_at)*1000 as expires_ms,
     extract(epoch from d.expires_at)*1000 as delegation_ms,
     extract(epoch from p.first_seen_at)*1000 as first_ms,
     extract(epoch from p.last_seen_at)*1000 as last_ms,
     extract(epoch from (select max(k.expires_at) from dpg_agent_private.credentials k where k.connection_id=c.id and k.revoked_at is null))*1000 as credential_ms
     from dpg_agent_private.connections c
     left join dpg_agent_private.delegations d on d.connection_id=c.id and d.employee_id=c.employee_id and d.connection_revision=c.revision and d.expires_at>now()
     left join dpg_agent_private.connection_contacts p on p.connection_id=c.id and p.employee_id=c.employee_id and p.connection_revision=c.revision
     order by (c.status='revoked'),c.created_at desc,c.id limit 101`,[]);
    const durable=await readDurableStatuses(tx,rows.slice(0,100).map(r=>r.id),true,oauth);
    const audits=await tx.query<AuditRow>(`select id,actor_id,employee_id,connection_id,reason,created_at
     from dpg_agent_private.connection_admin_events order by created_at desc,id desc limit 50`,[]);
    return {truncated:rows.length>100,connections:rows.slice(0,100).map(r=>({
     id:r.id,employeeId:r.employee_id,label:r.label,provider:r.provider,scopes:r.scopes,status:r.status,revision:r.revision,durable:durable.get(r.id),
     expiresAt:Number(r.expires_ms),delegationExpiresAt:ms(r.delegation_ms),firstSeenAt:ms(r.first_ms),lastSeenAt:ms(r.last_ms),credentialExpiresAt:ms(r.credential_ms)
    })),disconnectHistory:audits.map(a=>({id:String(a.id),actorId:a.actor_id,employeeId:a.employee_id,connectionId:a.connection_id,reason:a.reason,createdAt:new Date(a.created_at).toISOString()}))};
   });
  },
  async disconnect(actor:Actor,connectionId:string,expectedRevision:number,reason:string){
   const clean=reason.trim();
   if(!clean||clean.length>300||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)return false;
   return db.transaction(async tx=>{
    if(!await authorized(tx,actor))return false;
    const rows=await tx.query<{employee_id:string}>(`update dpg_agent_private.connections set status='revoked',revision=revision+1
     where id=$1::uuid and revision=$2 and status<>'revoked' returning employee_id`,[connectionId,expectedRevision]);
    if(rows.length!==1)return false;
    await tx.query(`delete from dpg_agent_private.delegations where connection_id=$1::uuid`,[connectionId]);
    await tx.query(`update dpg_agent_private.credentials set revoked_at=now()
     where connection_id=$1::uuid and revoked_at is null returning id`,[connectionId]);
    const audit=await tx.query<{id:string}>(`insert into dpg_agent_private.connection_admin_events
     (actor_id,employee_id,connection_id,previous_revision,action,reason)
     values($1::uuid,$2::uuid,$3::uuid,$4,'disconnect',$5) returning id`,[actor.employeeId,rows[0]!.employee_id,connectionId,expectedRevision,clean]);
    if(audit.length!==1)throw new Error("Administrative audit unavailable");
    return true;
   });
  }
 };
}
