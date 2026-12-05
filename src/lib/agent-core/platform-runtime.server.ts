import {OAUTH_RESOURCE_PATH} from "./oauth-transport-contract";
import {parseOAuthClients} from "./oauth-client-config";
import {createNativeOAuthRuntime} from "./native-oauth-runtime.server";
import {externalTaskRequestsVerified,durableAuthorizationVerified,nativeOAuthVerified} from "./pilot-gates.server";
import {OPERATION_METADATA} from "./metadata";
import { openMetadataDatabase } from "./postgres-driver.server";
import { createPlatformSessionVerifier,createPrivateOwnerSessionVerifier } from "./platform-session.server";
import { createPilotRuntime } from "./pilot-runtime.server";
import { EXECUTIVE_TOOLS } from "./executive-pack";
import { createCloudOwnerPilotRuntime } from "./cloud-owner-runtime.server";

function required(name: string) {
  const v = process.env[name]?.trim();
  if (!v) throw new Error("Missing pilot configuration.");
  return v;
}
let minute = -1;
let requestCount = 0;
export function readPlatformSettings() {
  const ref = required("DPG_AGENT_PROJECT_REF");
  const apiUrl=required("SUPABASE_URL").replace(/\/$/, "");
  const cloudApiUrl=/^https:\/\/c--[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-prod\.lovable\.cloud$/.test(apiUrl)?apiUrl:null;
  const managedRef=process.env["SUPABASE_PROJECT_ID"]?.trim()||process.env["VITE_SUPABASE_PROJECT_ID"]?.trim();
  if (!/^[a-z0-9]{20}$/.test(ref) ||
      (cloudApiUrl ? managedRef!==ref : apiUrl!==`https://${ref}.supabase.co`))
    throw new Error("Pilot project mismatch.");
  const apiKey = required("SUPABASE_PUBLISHABLE_KEY");
  if (!apiKey.startsWith("sb_publishable_")) {
    const payload = apiKey.split(".")[1];
    if (!payload || JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).role !== "anon")
      throw new Error("Pilot requires the publishable project key.");
  }
  const ownerId = required("DPG_AGENT_OWNER_ID");
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ownerId))
    throw new Error("Invalid pilot owner.");
  const origin = required("DPG_AGENT_ORIGIN");
  if (new URL(origin).origin !== origin || !origin.startsWith("https://"))
    throw new Error("Invalid pilot origin.");
  const key = required("DPG_AGENT_ENCRYPTION_KEY");
  if (!/^[0-9a-f]{64}$/i.test(key)) throw new Error("Invalid encryption configuration.");
  const reviewed = [
    ...new Set(
      required("DPG_AGENT_REVIEWED_TOOLS")
        .split(",")
        .map((x) => x.trim()),
    ),
  ];
  const teamMode=process.env["DPG_AGENT_PILOT_MODE"]==="employee-pilot";
  if(teamMode&&process.env["DPG_AGENT_EMPLOYEE_ENROLLMENT"]!=="authorization-verified")throw new Error("Employee enrollment not verified.");
  const expandedOwner=process.env["DPG_AGENT_OWNER_CATALOG"]==="authorization-verified";
  if(cloudApiUrl&&(teamMode||expandedOwner))throw new Error("Cloud owner bridge supports only the initial owner executive pilot.");
  if(reviewed.some(n=>{
    if(!teamMode&&!expandedOwner)return !EXECUTIVE_TOOLS.some(t=>t.name===n);
    return !Object.prototype.hasOwnProperty.call(OPERATION_METADATA,n)||OPERATION_METADATA[n as keyof typeof OPERATION_METADATA].risk==="approval";
  }))throw new Error("Unreviewed or non-read external operation.");
  let dbUrl:string|null=null;
  if(!cloudApiUrl){
    dbUrl=required("DPG_AGENT_METADATA_DATABASE_URL");
    const parsed=new URL(dbUrl);
    const direct=parsed.hostname===`db.${ref}.supabase.co`&&
      parsed.username==="dpg_agent_runtime"&&(!parsed.port||parsed.port==="5432");
    // Supavisor's custom-login username includes the project ref. Require the
    // exact pooler hostname supplied in the project's Connect dialog.
    const poolerHost=process.env["DPG_AGENT_POOLER_HOST"]?.trim();
    const pooled=!!poolerHost&&/^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(poolerHost)&&
      parsed.hostname===poolerHost&&parsed.username===`dpg_agent_runtime.${ref}`&&parsed.port==="5432";
    if((!direct&&!pooled)||!["postgresql:","postgres:"].includes(parsed.protocol)||!parsed.password||
       parsed.search||parsed.hash||parsed.pathname!=="/postgres")throw new Error("Invalid pilot database.");
  }
  return { ownerId, origin, key, reviewed, dbUrl,teamMode,cloudApiUrl };
}
// Worker sockets belong to the request that opened them. Only the rate counter
// is shared across requests. Handlers finish reading before the dispatcher closes the pool.
export async function getPlatformPilotRuntime() {
  const { ownerId, origin, key, reviewed, dbUrl,teamMode,cloudApiUrl } = readPlatformSettings();
  if(cloudApiUrl)return createCloudOwnerPilotRuntime({apiUrl:cloudApiUrl,serviceKey:required("SUPABASE_SERVICE_ROLE_KEY"),ownerId,origin,encryptionKey:key,reviewedTools:reviewed});
  if(!dbUrl)throw new Error("Native database configuration missing.");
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
    if (roles[0]?.safe !== true) throw new Error("Unsafe database login.");
    return true;
  };
  const verifier = teamMode ? createPlatformSessionVerifier(db,ownerId,true) : createPrivateOwnerSessionVerifier(db,ownerId);
  return {
    ...createPilotRuntime({
      db,
      encryptionKey: key,
      reviewedTools: reviewed,
      teamMode,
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
