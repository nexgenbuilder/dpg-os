import {readDurableStatuses,type OAuthStatusConfig} from "./durable-status.server";
import type { MetadataSql } from "./persistence.server";
import type { AgentCenterConnection, AgentCenterActivity } from "./agent-center-contract";

type ConnectionRow = { id: string; label: string; provider: AgentCenterConnection["provider"]; scopes: string[]; status: AgentCenterConnection["status"]; expires_ms: string|number; delegation_ms: string|number|null; first_seen_ms:string|number|null; last_seen_ms:string|number|null; credential_ms:string|number|null };
type EventRow = { execution_id: string; connection_id: string; operation: string; phase: AgentCenterActivity["phase"]; created_at: string|Date };
/** Only returns the authenticated owner's records. No digests or ciphertext. */
export function createAgentCenterReader(db: MetadataSql,oauth?:OAuthStatusConfig,streamlined=false) {
  return async (employeeId: string) => {
    const [rows, events] = await Promise.all([
      db.query<ConnectionRow>(`select c.id,c.label,c.provider,c.scopes,c.status,
        extract(epoch from c.expires_at)*1000 as expires_ms,
        ${streamlined?"case when g.connection_id is not null then extract(epoch from c.expires_at)*1000 else null end":"extract(epoch from d.expires_at)*1000"} as delegation_ms,
        extract(epoch from p.first_seen_at)*1000 as first_seen_ms,
        extract(epoch from p.last_seen_at)*1000 as last_seen_ms,
        extract(epoch from (select max(k.expires_at) from dpg_agent_private.credentials k where k.connection_id=c.id and k.revoked_at is null))*1000 as credential_ms
        from dpg_agent_private.connections c left join dpg_agent_private.delegations d
        on d.connection_id=c.id and d.employee_id=c.employee_id and d.connection_revision=c.revision
        and d.expires_at>now() and c.status='active' and c.expires_at>now()
        ${streamlined?"left join dpg_agent_private.owner_preview_grants g on g.connection_id=c.id and g.employee_id=c.employee_id and g.connection_revision=c.revision and c.status='active' and c.expires_at>now()":""}
        left join dpg_agent_private.connection_contacts p on p.connection_id=c.id and p.employee_id=c.employee_id and p.connection_revision=c.revision
        where c.employee_id=$1 order by c.created_at desc,c.id limit 100`,[employeeId]),
      db.query<EventRow>(`select execution_id,connection_id,operation,phase,created_at
        from dpg_agent_private.execution_events where employee_id=$1 order by created_at desc,id desc limit 100`,[employeeId]),
    ]);
    const durable=await readDurableStatuses(db,rows.map(r=>r.id),false,oauth);
    const connections: AgentCenterConnection[] = rows.map(r=>({id:r.id,label:r.label,provider:r.provider,scopes:r.scopes,status:r.status,durable:durable.get(r.id),
      expiresAt:Number(r.expires_ms),delegationExpiresAt:r.delegation_ms===null?null:Number(r.delegation_ms),firstSeenAt:r.first_seen_ms===null?null:Number(r.first_seen_ms),lastSeenAt:r.last_seen_ms===null?null:Number(r.last_seen_ms),credentialExpiresAt:r.credential_ms===null?null:Number(r.credential_ms)}));
    const activity: AgentCenterActivity[] = events.map(r=>({executionId:r.execution_id,connectionId:r.connection_id,
      operation:r.operation,phase:r.phase,createdAt:new Date(r.created_at).toISOString()}));
    return { connections, activity };
  };
}
