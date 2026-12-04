import type {AgentCenterConnection} from "./agent-center-contract";
/** Connected means previously verified contact and a renewable authorization,
 * not a continuous socket or current operation. Access expiry is routine. */
export function connectionState(c:Omit<AgentCenterConnection,"provider">,enabled:boolean,now=Date.now(),durableEnabled=false,oauthEnabled=false){
 if(c.status==="revoked")return "Disconnected";
 if(c.status==="suspended")return "Suspended";
 if(c.durable){
  if(c.durable.employeeEligible===false)return "Employee access disabled";
  if(!c.durable.consentCurrent||!c.durable.refreshAvailable)return "Reconnect required";
  if(!durableEnabled||(c.durable.transport==="oauth"&&!oauthEnabled))return "Authorization paused";
  if(c.durable.transport==="oauth"&&c.durable.oauthRegistrationActive!==true)return "Client registration unavailable";
  return c.firstSeenAt?"Connected":"Awaiting first contact";
 }
 if(c.expiresAt<=now||c.credentialExpiresAt===null||(c.credentialExpiresAt!==undefined&&c.credentialExpiresAt<=now))return "Credential expired";
 if(!c.delegationExpiresAt||c.delegationExpiresAt<=now)return "Authorization required";
 if(!enabled)return "Discovery only";
 return c.firstSeenAt?"Connected":"Awaiting first contact";
}
