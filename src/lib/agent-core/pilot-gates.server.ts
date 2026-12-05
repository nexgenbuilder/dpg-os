/** Explicit temporary owner-only mode; cannot activate in production or team mode. */
export function streamlinedOwnerPilot(){
 const env=process.env,ref=env["DPG_AGENT_PROJECT_REF"];
 return env["VERCEL_ENV"]==="preview"&&env["DPG_AGENT_OWNER_SETUP_MODE"]==="streamlined"&&
 env["DPG_AGENT_PILOT_MODE"]==="owner-pilot"&&!!ref&&/^[a-z0-9]{20}$/.test(ref)&&
 ref===env["DPG_AGENT_STAGING_PROJECT_REF"]&&!!env["DPG_AGENT_PRODUCTION_PROJECT_REF"]&&ref!==env["DPG_AGENT_PRODUCTION_PROJECT_REF"];
}
export function externalReadsVerified() {
  return streamlinedOwnerPilot() || process.env["DPG_AGENT_EXTERNAL_READS"] === "authorization-verified";
}

export function externalTaskRequestsVerified(){return !streamlinedOwnerPilot()&&externalReadsVerified()&&process.env["DPG_AGENT_EXTERNAL_TASK_REQUESTS"]==="authorization-verified";}

/** Independent acceptance gate; never enabled by a normal pilot setting. */
export function durableAuthorizationVerified(){return externalReadsVerified()&&process.env["DPG_AGENT_DURABLE_AUTHORIZATION"]==="authorization-verified";}

export function nativeOAuthVerified(){return durableAuthorizationVerified()&&process.env["DPG_AGENT_NATIVE_OAUTH"]==="authorization-verified";}
