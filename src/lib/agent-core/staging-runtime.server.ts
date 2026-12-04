import { openMetadataDatabase } from "./postgres-driver.server";
import { createStagingSessionVerifier } from "./staging-session.server";
import { createPilotRuntime } from "./pilot-runtime.server";
import { OPERATION_METADATA } from "./metadata";

function required(name:string){const v=process.env[name]?.trim();if(!v)throw new Error("Missing pilot configuration.");return v;}
let cached:Promise<ReturnType<typeof createPilotRuntime>>|undefined;
/** Staging-only. No defaults, no fallback to the company's production credentials.
 * Environment values must be configured on an independently reviewed staging deployment. */
async function initialize(){
  if(required("DPG_AGENT_PILOT_MODE")!=="staging"||required("DPG_AGENT_STAGE_REVIEWED")!=="yes")throw new Error("Pilot disabled.");
  const ref=required("DPG_AGENT_STAGING_PROJECT_REF"),prod=required("DPG_AGENT_PRODUCTION_PROJECT_REF");
  if(!/^[a-z0-9]{20}$/.test(ref)||!/^[a-z0-9]{20}$/.test(prod)||ref===prod||
      new URL(required("SUPABASE_URL")).origin!==`https://${ref}.supabase.co`)throw new Error("Staging project mismatch.");
  const origin=required("DPG_AGENT_STAGING_ORIGIN");
  if(new URL(origin).origin!==origin||!origin.startsWith("https://"))throw new Error("Invalid staging origin.");
  const key=required("DPG_AGENT_ENCRYPTION_KEY");
  if(!/^[0-9a-f]{64}$/i.test(key))throw new Error("Invalid encryption configuration.");
  const reviewed=[...new Set(required("DPG_AGENT_REVIEWED_TOOLS").split(",").map(x=>x.trim()))];
  if(reviewed.some(n=>!Object.prototype.hasOwnProperty.call(OPERATION_METADATA,n)||
      OPERATION_METADATA[n as keyof typeof OPERATION_METADATA].risk==="approval"))throw new Error("Invalid reviewed tools.");
  const dbUrl=required("DPG_AGENT_METADATA_DATABASE_URL");
  const parsed=new URL(dbUrl);
  // Require the direct staging host; no arbitrary pooler URL or production project fallback.
  if(parsed.hostname!==`db.${ref}.supabase.co`)throw new Error("Metadata database is not the designated staging project.");
  const {db,close}=openMetadataDatabase(dbUrl);
  try{
    const roles=await db.query<{safe:boolean}>(`select current_user<>'postgres' and current_user<>'service_role'
      and not r.rolsuper and not r.rolbypassrls and not r.rolcreaterole and not r.rolcreatedb
      and pg_has_role(current_user,'dpg_agent_metadata','USAGE') as safe
      from pg_catalog.pg_roles r where r.rolname=current_user`,[]);
    if(roles[0]?.safe!==true)throw new Error("Unsafe database login.");
    // Fail at startup when expected grants/schema are missing. No write or secret read.
    await db.query("select id from dpg_agent_private.connections limit 0",[]);
    await db.query("select connection_id from dpg_agent_private.delegations limit 0",[]);
    const verifier=createStagingSessionVerifier(db);
    await verifier.employeeLookup("00000000-0000-0000-0000-000000000000");
    await verifier.isSessionActive("00000000-0000-0000-0000-000000000000","00000000-0000-0000-0000-000000000000");
    // Aggregate per-process brake only. Deployment-level pre-auth throttling must
    // be independently configured and confirmed as part of the staging review.
    let minute=-1,count=0;
    const allowRequest=async(request:Request)=>{
      if(new URL(request.url).origin!==origin)return false;
      const current=Math.floor(Date.now()/60000);
      if(minute!==current){minute=current;count=0;}
      return ++count<=120;
    };
    return createPilotRuntime({db,encryptionKey:key,reviewedTools:reviewed,allowedOrigins:[origin],allowRequest,...verifier});
  }catch(error){await close().catch(()=>{});throw error;}
}
export async function getStagingPilotRuntime(){
  if(process.env["DPG_AGENT_PILOT_MODE"]!=="staging")return null;
  // Failed initialization may be retried on a later request; no exception details exposed.
  cached??=initialize().catch(error=>{cached=undefined;throw error;});
  return cached;
}
