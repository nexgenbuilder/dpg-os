export function externalReadsVerified() {
  return process.env["DPG_AGENT_EXTERNAL_READS"] === "authorization-verified";
}

export function externalTaskRequestsVerified(){return externalReadsVerified()&&process.env["DPG_AGENT_EXTERNAL_TASK_REQUESTS"]==="authorization-verified";}

/** Independent acceptance gate; never enabled by a normal pilot setting. */
export function durableAuthorizationVerified(){return externalReadsVerified()&&process.env["DPG_AGENT_DURABLE_AUTHORIZATION"]==="authorization-verified";}

export function nativeOAuthVerified(){return durableAuthorizationVerified()&&process.env["DPG_AGENT_NATIVE_OAUTH"]==="authorization-verified";}
