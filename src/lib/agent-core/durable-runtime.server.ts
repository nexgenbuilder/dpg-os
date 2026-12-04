import {createDurableConsentStore} from "./durable-consent-store.server";
import {createRenewableCredentialStore} from "./renewable-credentials.server";
import {createDurableEmployeeLookup,createDurableWorkBridge} from "./durable-work-bridge.server";
import {createDurableOperatorHandler} from "./durable-operator-http.server";
import {DURABLE_READ_TOOLS} from "./durable-operator-contract";
import type {MetadataDatabase} from "./persistence.server";
/** Explicit staging gate must be checked by the caller. Do not enable before
 * SQL, credential lifecycle, edge rate limiting and transport acceptance. */
export function createDurableRuntime(input:{db:MetadataDatabase;ownerId:string;teamMode:boolean;reviewedTools:readonly string[];allowedOrigins:readonly string[];allowRequest:(request:Request)=>Promise<boolean>}){
 const reviewed=input.reviewedTools.filter(t=>DURABLE_READ_TOOLS.some(name=>name===t));
 const db=input.db;
 const consent=createDurableConsentStore(db);
 const keys=createRenewableCredentialStore(db,createDurableEmployeeLookup(input.ownerId,input.teamMode,reviewed));
 const operator=createDurableOperatorHandler({allowRequest:input.allowRequest,allowedOrigins:input.allowedOrigins,reviewedTools:reviewed,authenticate:keys.authenticate,refresh:keys.refresh,readWork:createDurableWorkBridge(db,keys,reviewed),
  reserveRequest:async(connectionId,employeeId,revision)=>{
   const rows=await db.query<{request_count:number}>(`insert into dpg_agent_private.request_buckets(connection_id,bucket_start,request_count)
    select c.id,date_trunc('minute',now()),1 from dpg_agent_private.connections c
    join dpg_agent_private.durable_consents g on g.connection_id=c.id and g.employee_id=c.employee_id and g.security_revision=c.revision
    where c.id=$1 and c.employee_id=$2 and c.revision=$3 and c.status='active' and g.revoked_at is null
    on conflict(connection_id,bucket_start) do update set request_count=request_buckets.request_count+1
    where request_buckets.request_count<60 returning request_count`,[connectionId,employeeId,revision]);
   return rows.length===1;
  },
  recordContact:async(connectionId,employeeId,revision)=>{
   await db.query(`insert into dpg_agent_private.connection_contacts as p
    (connection_id,employee_id,connection_revision,first_seen_at,last_seen_at)
    select c.id,c.employee_id,c.revision,statement_timestamp(),statement_timestamp()
    from dpg_agent_private.connections c join dpg_agent_private.durable_consents g
     on g.connection_id=c.id and g.employee_id=c.employee_id and g.security_revision=c.revision
    where c.id=$1 and c.employee_id=$2 and c.revision=$3 and c.status='active' and g.revoked_at is null
    and exists(select 1 from dpg_agent_private.renewable_credentials k where k.connection_id=c.id and k.security_revision=c.revision
     and k.consumed_at is null and k.revoked_at is null and k.access_expires_at>now())
    on conflict(connection_id) do update set connection_revision=excluded.connection_revision,
    first_seen_at=case when p.connection_revision=excluded.connection_revision then least(p.first_seen_at,excluded.first_seen_at) else excluded.first_seen_at end,
    last_seen_at=case when p.connection_revision=excluded.connection_revision then greatest(p.last_seen_at,excluded.last_seen_at) else excluded.last_seen_at end
    where p.employee_id=excluded.employee_id and p.connection_revision<=excluded.connection_revision returning connection_id`,[connectionId,employeeId,revision]);
  }});
 return {consent,keys,operator,reviewed};
}
