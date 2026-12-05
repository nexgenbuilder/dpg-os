import {recognizedRoles} from "./employee-packs";
import type { MetadataSql } from "./persistence.server";
import { readDelegationClaims } from "./delegation-crypto.server";
import { readAssistantContext } from "../assistant/context.server";

/** The private metadata role has column-limited lookup grants from migration 0036. No service-role client. Session age is
 * conservatively capped at 15 minutes; project timeout settings must be reviewed. */
export function createPlatformSessionVerifier(db: MetadataSql, pilotOwnerId: string,teamMode=false) {
  const employeeLookup = async (employeeId: string) => {
    if(teamMode&&employeeId!==pilotOwnerId){
      const rows=await db.query<{role:string}>(`select distinct r.role::text as role from auth.users u
        join dpg_agent_private.enrolled_employees e on e.employee_id=u.id and e.enabled
        join public.profiles p on p.id=u.id and p.is_active
        join public.user_roles r on r.user_id=u.id
        where u.id=$1::uuid and u.deleted_at is null and not coalesce(u.is_anonymous,false)
        and (u.banned_until is null or u.banned_until<=now())`,[employeeId]);
      const roles=recognizedRoles(rows.map(r=>r.role)).filter(r=>r!=="owner_admin");
      return roles.length?{userId:employeeId,roles,active:true}:null;
    }
    if (employeeId !== pilotOwnerId) return null;
    const rows = await db.query<{ active: boolean }>(
      `select exists(select 1 from auth.users u
      join dpg_agent_private.pilot_owner o on o.employee_id=u.id
      join public.profiles p on p.id=u.id and p.is_active
      join public.user_roles r on r.user_id=u.id
      where u.id=$1::uuid and u.deleted_at is null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=now()) and r.role::text='owner_admin') as active`,
      [employeeId],
    );
    return rows[0]?.active === true
      ? { userId: employeeId, roles: ["owner_admin"], active: true }
      : null;
  };
  const isSessionActive = async (employeeId: string, sessionId: string) => {
    const rows = await db.query<{ active: boolean }>(
      `select exists(select 1 from auth.sessions s
      where s.id=$1::uuid and s.user_id=$2::uuid and (s.not_after is null or s.not_after>now())
      and s.created_at>now()-interval '15 minutes' and s.created_at<=now()) as active`,
      [sessionId, employeeId],
    );
    return rows[0]?.active === true && !!(await employeeLookup(employeeId));
  };
  return { employeeLookup, isSessionActive, verifyHumanMutation:createHumanMutationVerifier(employeeLookup,isSessionActive,teamMode) };
}

/** Hosted Supabase restricts auth schema USAGE even for a column-limited
 * custom role. Use the reviewed, private boolean identity helper installed by
 * 0065 over the native PostgreSQL connection. No service key or HTTP bridge
 * is needed, and no auth records are returned to the runtime. Owner-only. */
export function createPrivateOwnerSessionVerifier(db:MetadataSql,pilotOwnerId:string,streamlined=false) {
  const verify=async(employeeId:string,sessionId:string|null,requireSession:boolean)=>{
    if(employeeId!==pilotOwnerId)return false;
    const rows=await db.query<{active:boolean}>(
      "select dpg_agent_private.verify_cloud_owner_identity($1::uuid,$2::uuid,$3::boolean) as active",
      [employeeId,sessionId,requireSession?"true":"false"],
    );
    return rows[0]?.active===true;
  };
  const employeeLookup=async(employeeId:string)=>
    await verify(employeeId,null,false)?{userId:employeeId,roles:["owner_admin"],active:true}:null;
  const isSessionActive=async(employeeId:string,sessionId:string)=>{
    if(!streamlined)return verify(employeeId,sessionId,true);
    if(employeeId!==pilotOwnerId)return false;
    const rows=await db.query<{active:boolean}>("select dpg_agent_private.verify_owner_preview_session($1::uuid,$2::uuid) as active",[employeeId,sessionId]);
    return rows[0]?.active===true;
  };
  return {employeeLookup,isSessionActive,verifyHumanMutation:createHumanMutationVerifier(employeeLookup,isSessionActive,false,!streamlined)};
}

/** Both native and managed runtimes enforce the same fresh human MFA check. */
export function createHumanMutationVerifier(
  employeeLookup: import("./connections.server").EmployeeLookup,
  isSessionActive: (employeeId:string,sessionId:string)=>Promise<boolean>,
  teamMode=false,
  requireMfa=true,
) {
  return async (request: Request, employeeId: string, sessionId: string) => {
    // Called after owner auth, but verify the bearer again before using AAL claim.
    const auth = request.headers.get("authorization") ?? "";
    if (!/^Bearer [^\s]+$/i.test(auth)) return false;
    const token = auth.slice(7),
      claims = readDelegationClaims(token);
    if (
      !claims ||
      claims.employeeId !== employeeId ||
      claims.sessionId !== sessionId ||
      claims.expiresAt <= Date.now()
    )
      return false;
    try {
      const context = await readAssistantContext(request);
      const verified=await employeeLookup(employeeId);
      if(context.userId!==employeeId||!verified||!(teamMode?recognizedRoles(context.roles).some(r=>verified.roles.includes(r)):context.roles.includes("owner_admin")))return false;
      if(!requireMfa)return await isSessionActive(employeeId,sessionId);
      const payload = token.split(".")[1];
      if (!payload) return false;
      const decoded: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      return (
        !!decoded &&
        typeof decoded === "object" &&
        "aal" in decoded &&
        decoded.aal === "aal2" &&
        (await isSessionActive(employeeId, sessionId))
      );
    } catch {
      return false;
    }
  };
}
