import type {MetadataSql} from "./persistence.server";
/** Contact is evidence of successful credential authentication, not proof of
 * provider identity, a continuous socket or active work. Revision changes
 * invalidate previous evidence. Never persist secrets or request payloads. */
export function createConnectionContactRecorder(db:MetadataSql){
 return async (connectionId:string,employeeId:string,revision:number)=>{
  await db.query(`insert into dpg_agent_private.connection_contacts as p
   (connection_id,employee_id,connection_revision,first_seen_at,last_seen_at)
   select c.id,c.employee_id,c.revision,statement_timestamp(),statement_timestamp()
   from dpg_agent_private.connections c
   where c.id=$1 and c.employee_id=$2 and c.revision=$3
   and c.status='active' and c.expires_at>now()
   and exists(select 1 from dpg_agent_private.credentials k where k.connection_id=c.id
    and k.revoked_at is null and k.expires_at>now())
   on conflict(connection_id) do update set
    connection_revision=excluded.connection_revision,
    first_seen_at=case when p.connection_revision=excluded.connection_revision then least(p.first_seen_at,excluded.first_seen_at) else excluded.first_seen_at end,
    last_seen_at=case when p.connection_revision=excluded.connection_revision then greatest(p.last_seen_at,excluded.last_seen_at) else excluded.last_seen_at end
   where p.employee_id=excluded.employee_id and p.connection_revision<=excluded.connection_revision
   returning connection_id`,[connectionId,employeeId,revision]);
 };
}
