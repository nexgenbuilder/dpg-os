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
