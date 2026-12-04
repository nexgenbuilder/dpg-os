export function externalReadsVerified() {
  return process.env["DPG_AGENT_EXTERNAL_READS"] === "authorization-verified";
}

export function externalTaskRequestsVerified(){return externalReadsVerified()&&process.env["DPG_AGENT_EXTERNAL_TASK_REQUESTS"]==="authorization-verified";}
