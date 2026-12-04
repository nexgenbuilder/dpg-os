import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

/** An opaque DPG capability credential, never a database JWT or provider API key. */
const FORMAT = /^dpg_agent_v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/;
const DIGEST = /^[0-9a-f]{64}$/;
export function parseAgentCredential(token: unknown) {
  if (typeof token !== "string" || token.length !== 93) return null;
  const parts = FORMAT.exec(token);
  if (!parts?.[1]) return null;
  return { credentialId: parts[1], digest: createHash("sha256").update(token).digest("hex") };
}

export function createAgentCredential() {
  const credentialId = randomUUID();
  const token = `dpg_agent_v1.${credentialId}.${randomBytes(32).toString("base64url")}`;
  const parsed = parseAgentCredential(token);
  if (!parsed) throw new Error("Unable to generate credential.");
  return { credentialId, token, digest: parsed.digest };
}

export function matchCredentialDigest(candidate: string, stored: string) {
  if (!DIGEST.test(candidate) || !DIGEST.test(stored)) return false;
  return timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(stored, "hex"));
}
