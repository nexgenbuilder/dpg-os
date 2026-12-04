import type {OAuthClient} from "./oauth-policy";
import type {MetadataSql} from "./persistence.server";
import type {DurableConnectionStatus} from "./agent-center-contract";
export type OAuthStatusConfig={clients:readonly OAuthClient[];resource:string};
type Row={client_id:string|null;redirect_uri:string|null;resource:string|null;id:string;employee_id:string;current_consent:boolean;refresh_available:boolean;generation:number|null;access_ms:string|number|null;employee_eligible:boolean};
/** No secrets in the dashboard. Historical consent identifies durable mode
 * even after disconnect or manual security revision changes. */
export async function readDurableStatuses(db:MetadataSql,ids:readonly string[],company=false,oauth?:OAuthStatusConfig){
 const result=new Map<string,DurableConnectionStatus>();
 if(!ids.length)return result;
 // The employee self-view already has verified active enrollment. Company
 // view independently checks target account, active profile and role.
 const eligible=company?`exists(select 1 from auth.users u join public.profiles p on p.id=u.id and p.is_active
  where u.id=c.employee_id and u.deleted_at is null and not coalesce(u.is_anonymous,false)
  and (u.banned_until is null or u.banned_until<=now())
  and (exists(select 1 from dpg_agent_private.pilot_owner o join public.user_roles r on r.user_id=o.employee_id
   where o.employee_id=c.employee_id and r.role::text='owner_admin')
  or exists(select 1 from dpg_agent_private.enrolled_employees e join public.user_roles r on r.user_id=e.employee_id
   where e.employee_id=c.employee_id and e.enabled and r.role::text in ('business_development','sales_rep','project_manager','accounting','estimator','field'))))`:"true";
 const rows=await db.query<Row>(`select c.id,c.employee_id,
  exists(select 1 from dpg_agent_private.durable_consents g where g.connection_id=c.id and g.employee_id=c.employee_id and g.security_revision=c.revision and g.revoked_at is null) as current_consent,
  coalesce(k.consumed_at is null and k.revoked_at is null and k.id is not null,false) as refresh_available,
  a.client_id,a.redirect_uri,a.resource,k.generation,floor(extract(epoch from k.access_expires_at)*1000) as access_ms,${eligible} as employee_eligible
  from dpg_agent_private.connections c
  left join dpg_agent_private.oauth_authorization_codes a on a.connection_id=c.id and a.consumed_at is not null
  left join lateral(select id,generation,consumed_at,revoked_at,access_expires_at from dpg_agent_private.renewable_credentials
   where connection_id=c.id and security_revision=c.revision order by generation desc limit 1) k on true
  where c.id=any($1::uuid[]) and exists(select 1 from dpg_agent_private.durable_consents g where g.connection_id=c.id)`,[ids]);
 for(const r of rows)result.set(r.id,{consentCurrent:r.current_consent,refreshAvailable:r.refresh_available,generation:r.generation,accessExpiresAt:r.access_ms===null?null:Number(r.access_ms),employeeEligible:r.employee_eligible,transport:r.client_id?"oauth":"manual",...(r.client_id&&oauth?{oauthRegistrationActive:r.resource===oauth.resource&&oauth.clients.some(c=>c.id===r.client_id&&r.redirect_uri!==null&&c.redirectUris.includes(r.redirect_uri))}:{})});
 return result;
}
export async function isDurableConnection(db:MetadataSql,connectionId:string,employeeId:string){
 const rows=await db.query<{ok:boolean}>(`select exists(select 1 from dpg_agent_private.durable_consents where connection_id=$1::uuid and employee_id=$2::uuid) as ok`,[connectionId,employeeId]);
 return rows[0]?.ok===true;
}
