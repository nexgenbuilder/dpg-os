const MAX_BODY = 32 * 1024;
export const jsonResponse = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
});
export async function boundedBody(request: Request): Promise<unknown> {
  if (!request.body) throw new Error("Missing body.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0, body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY) throw new Error("Payload too large.");
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}

/** Safe, bounded diagnosis for a verified human. Never relay upstream text,
 * credentials, SQL, response bodies, or provider URLs to a browser. */
export type MetadataFailureCode="AGENT_METADATA_NETWORK"|"AGENT_METADATA_AUTH"|
  "AGENT_METADATA_SCHEMA"|"AGENT_METADATA_RESPONSE"|"AGENT_METADATA_BACKEND";
export class MetadataBridgeError extends Error {
  constructor(readonly code:MetadataFailureCode) {
    super("Owner metadata RPC unavailable.");
    this.name="MetadataBridgeError";
  }
}

/** Fixed, non-secret startup failure categories. Never return raw driver errors. */
export type PilotStartupCode =
  "PILOT_CONFIG_MISSING"|"PILOT_CONFIG_PROJECT"|"PILOT_CONFIG_KEY"|"PILOT_CONFIG_OWNER"|
  "PILOT_CONFIG_ORIGIN"|"PILOT_CONFIG_ENCRYPTION"|"PILOT_CONFIG_ENROLLMENT"|"PILOT_CONFIG_TOOLS"|
  "PILOT_CONFIG_DB_URL"|"PILOT_CONFIG_DB_HOST"|"PILOT_CONFIG_DB_LOGIN"|"PILOT_DB_ROLE"|
  "PILOT_DB_AUTH"|"PILOT_DB_NETWORK"|"PILOT_DB_TLS"|"PILOT_DB_SCHEMA"|"PILOT_DB_FAILURE";
export class PilotStartupError extends Error {
  constructor(readonly code:PilotStartupCode,message:string) { super(message); this.name="PilotStartupError"; }
}
export function classifyPilotFailure(error:unknown):PilotStartupCode|undefined {
  if(error instanceof PilotStartupError)return error.code;
  if(!error||typeof error!=="object")return;
  const c="code" in error?String(error.code):"";
  if(["28P01","28000"].includes(c))return "PILOT_DB_AUTH";
  if(["42501","42P01","42883","3F000","42703"].includes(c))return "PILOT_DB_SCHEMA";
  if(["ECONNREFUSED","ECONNRESET","ETIMEDOUT","ENETUNREACH","EHOSTUNREACH","ENOTFOUND","EAI_AGAIN","CONNECT_TIMEOUT","CONNECTION_CLOSED","CONNECTION_ENDED","57P03","53300"].includes(c)||c.startsWith("08"))return "PILOT_DB_NETWORK";
  if(["SELF_SIGNED_CERT_IN_CHAIN","UNABLE_TO_VERIFY_LEAF_SIGNATURE","UNABLE_TO_GET_ISSUER_CERT_LOCALLY","CERT_HAS_EXPIRED","ERR_TLS_CERT_ALTNAME_INVALID","DEPTH_ZERO_SELF_SIGNED_CERT"].includes(c))return "PILOT_DB_TLS";
  if(/^[0-9A-Z]{5}$/.test(c))return "PILOT_DB_FAILURE";
  return undefined;
}
