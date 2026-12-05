import {OAUTH_RESOURCE_PATH} from "./oauth-transport-contract";
import {parseOAuthClients} from "./oauth-client-config";
import {createNativeOAuthRuntime} from "./native-oauth-runtime.server";
import {externalTaskRequestsVerified,durableAuthorizationVerified,nativeOAuthVerified,streamlinedOwnerPilot} from "./pilot-gates.server";
import {OPERATION_METADATA} from "./metadata";
import { openMetadataDatabase } from "./postgres-driver.server";
import { createPlatformSessionVerifier,createPrivateOwnerSessionVerifier } from "./platform-session.server";
import { createPilotRuntime } from "./pilot-runtime.server";
import {REHEARSAL_READ_NAMES,REHEARSAL_DRAFT_NAMES} from "./rehearsal-operations.server";
import { EXECUTIVE_TOOLS } from "./executive-pack";
import { PilotStartupError } from "./transport-utils";

function required(name: string) {
  const v = process.env[name]?.trim();
  if (!v) throw new PilotStartupError("PILOT_CONFIG_MISSING",`Missing pilot configuration: ${name}`);
  return v;
}
let minute = -1;
let requestCount = 0;
export function readPlatformSettings() {
  const ref = required("DPG_AGENT_PROJECT_REF");
  const apiUrl=required("SUPABASE_URL").replace(/\/$/, "");
  if (!/^[a-z0-9]{20}$/.test(ref) || apiUrl!==`https://${ref}.supabase.co`)
    throw new PilotStartupError("PILOT_CONFIG_PROJECT","Pilot project mismatch.");
  const apiKey = required("SUPABASE_PUBLISHABLE_KEY");
  if (!apiKey.startsWith("sb_publishable_")) {
    const payload = apiKey.split(".")[1];
    if (!payload || JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).role !== "anon")
      throw new PilotStartupError("PILOT_CONFIG_KEY","Pilot requires the publishable project key.");
  }
  const ownerId = required("DPG_AGENT_OWNER_ID");
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ownerId))
    throw new PilotStartupError("PILOT_CONFIG_OWNER","Invalid pilot owner.");
  const origin = required("DPG_AGENT_ORIGIN");
  if (!/^https:\/\/[^/]+$/.test(origin) || new URL(origin).origin !== origin)
    throw new PilotStartupError("PILOT_CONFIG_ORIGIN","Invalid pilot origin.");
  const key = required("DPG_AGENT_ENCRYPTION_KEY");
  if (!/^[0-9a-f]{64}$/i.test(key)) throw new PilotStartupError("PILOT_CONFIG_ENCRYPTION","Invalid encryption configuration.");
  const reviewed = [
    ...new Set(
      required("DPG_AGENT_REVIEWED_TOOLS")
        .split(",")
        .map((x) => x.trim()),
    ),
  ];
  const teamMode=process.env["DPG_AGENT_PILOT_MODE"]==="employee-pilot";
  if(teamMode&&process.env["DPG_AGENT_EMPLOYEE_ENROLLMENT"]!=="authorization-verified")throw new PilotStartupError("PILOT_CONFIG_ENROLLMENT","Employee enrollment not verified.");
  const expandedOwner=process.env["DPG_AGENT_OWNER_CATALOG"]==="authorization-verified";
  if(reviewed.some(n=>{
    if(streamlinedOwnerPilot())return ![...EXECUTIVE_TOOLS.map(t=>t.name),...REHEARSAL_READ_NAMES,...REHEARSAL_DRAFT_NAMES].some(t=>t===n);
    if(!teamMode&&!expandedOwner)return !EXECUTIVE_TOOLS.some(t=>t.name===n);
    return !Object.prototype.hasOwnProperty.call(OPERATION_METADATA,n)||["approval","draft"].includes(OPERATION_METADATA[n as keyof typeof OPERATION_METADATA].risk);
  }))throw new PilotStartupError("PILOT_CONFIG_TOOLS","Unreviewed or non-read external operation.");
  // Keep the runtime password separate from the non-secret pooler address.
  // The legacy URL remains supported for existing environments.
  const password=process.env["DPG_AGENT_METADATA_DATABASE_PASSWORD"]?.trim();
  const dbUrl=password
    ? `postgresql://dpg_agent_runtime.${ref}:${encodeURIComponent(password)}@${required("DPG_AGENT_POOLER_HOST")}:5432/postgres`
    : required("DPG_AGENT_METADATA_DATABASE_URL");
  {
    let parsed:URL;
    try { parsed=new URL(dbUrl); } catch {
      throw new PilotStartupError("PILOT_CONFIG_DB_URL","Invalid pilot database URL syntax.");
    }
    if(!["postgresql:","postgres:"].includes(parsed.protocol)||!parsed.password||
       parsed.search||parsed.hash||parsed.pathname!=="/postgres")
      throw new PilotStartupError("PILOT_CONFIG_DB_URL","Invalid pilot database URL parameters.");
    const direct=parsed.hostname===`db.${ref}.supabase.co`;
    const poolerHost=process.env["DPG_AGENT_POOLER_HOST"]?.trim();
    if(direct){
      if(parsed.username!=="dpg_agent_runtime"|| (parsed.port&&parsed.port!=="5432"))
        throw new PilotStartupError("PILOT_CONFIG_DB_LOGIN","Invalid pilot database direct login or port.");
    } else {
      // A verified deployment region is an alternative to a separately copied
      // hostname. Never infer a region from the untrusted connection string.
      // Supavisor routes by the exact project-qualified login checked below.
      const region=process.env["DPG_AGENT_POOLER_REGION"]?.trim();
      const official=/^aws-([0-9]+-)?([a-z0-9-]+)\.pooler\.supabase\.com$/.exec(parsed.hostname);
      const regional=!!region&&/^[a-z]{2}(?:-[a-z]+)+-[0-9]+$/.test(region)&&official?.[2]===region;
      const pinned=!!poolerHost&&/^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(poolerHost)&&parsed.hostname===poolerHost;
      if(!official||(region?!regional:!pinned))
        throw new PilotStartupError("PILOT_CONFIG_DB_HOST","Invalid pilot database pooler hostname.");
      if(parsed.username!==`dpg_agent_runtime.${ref}`||parsed.port!=="5432")
        throw new PilotStartupError("PILOT_CONFIG_DB_LOGIN","Invalid pilot database pooler login or port.");
    }
  }
  return { ownerId, origin, key, reviewed, dbUrl,teamMode };
}
// Database connections belong to the request that opened them. Only the rate counter
// is shared across requests. Handlers finish reading before the dispatcher closes the pool.
export async function getPlatformPilotRuntime() {
  const { ownerId, origin, key, reviewed, dbUrl,teamMode } = readPlatformSettings();
  if(!dbUrl)throw new PilotStartupError("PILOT_CONFIG_MISSING","Native database configuration missing.");
  const clients=teamMode&&nativeOAuthVerified()&&reviewed.includes("my_work_summary")?parseOAuthClients(required("DPG_AGENT_OAUTH_CLIENTS")):null;
  const { db, close } = openMetadataDatabase(dbUrl);
  const allowRequest = async (request: Request) => {
    if (new URL(request.url).origin !== origin) return false;
    const current = Math.floor(Date.now() / 60000);
    if (minute !== current) {
      minute = current;
      requestCount = 0;
    }
    if (++requestCount > 120) return false;
    const roles = await db.query<{ safe: boolean }>(
      `select current_user='dpg_agent_runtime' and not pg_has_role(current_user,'service_role','MEMBER') and not pg_has_role(current_user,'postgres','MEMBER')
      and not r.rolsuper and not r.rolbypassrls and not r.rolcreaterole and not r.rolcreatedb
      and pg_has_role(current_user,'dpg_agent_metadata','USAGE') as safe
      from pg_catalog.pg_roles r where r.rolname=current_user`,
      [],
    );
    if (roles[0]?.safe !== true) throw new PilotStartupError("PILOT_DB_ROLE","Unsafe database login.");
    return true;
  };
  const verifier = teamMode ? createPlatformSessionVerifier(db,ownerId,true) : createPrivateOwnerSessionVerifier(db,ownerId,streamlinedOwnerPilot());
  return {
    ...createPilotRuntime({
      db,
      encryptionKey: key,
      reviewedTools: reviewed,
      teamMode,
      streamlined:streamlinedOwnerPilot(),
      taskActionsEnabled:externalTaskRequestsVerified(),
      ...(teamMode&&durableAuthorizationVerified() ? {durableOwnerId:ownerId} : {}),
      ...(clients ? {oauthStatus:{clients,resource:origin+OAUTH_RESOURCE_PATH}} : {}),
      ...(teamMode&&process.env["DPG_AGENT_COMPANY_ADMIN"]==="authorization-verified" ? {companyAdminOwnerId:ownerId} : {}),
      allowedOrigins: [origin],
      allowRequest,
      ...verifier,
    }),
    ...(clients ? {oauth:createNativeOAuthRuntime({db,ownerId,teamMode,origin,clients,reviewedTools:reviewed,allowedOrigins:[origin],allowRequest})} : {}),
    close,
  };
}
