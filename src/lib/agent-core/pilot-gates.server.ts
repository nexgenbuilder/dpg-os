export function externalReadsVerified() {
  return process.env["DPG_AGENT_EXTERNAL_READS"] === "authorization-verified";
}
