import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const MAX_DELEGATION_MS = 15 * 60 * 1000;
export type DelegationBinding = { connectionId: string; employeeId: string; sessionId: string; expiresAt: number };
export type SealedDelegation = DelegationBinding & { ciphertext: string };
const aad = (binding: DelegationBinding) => Buffer.from(JSON.stringify([
  "dpg-delegation-v1", binding.connectionId, binding.employeeId, binding.sessionId, binding.expiresAt,
]));
function keyBytes(key: string) {
  if (!/^[a-f0-9]{64}$/i.test(key)) throw new Error("Invalid delegation encryption key.");
  return Buffer.from(key, "hex");
}
export function sealDelegation(token: string, binding: DelegationBinding, key: string, now = Date.now()): SealedDelegation {
  if (!Number.isSafeInteger(binding.expiresAt) || binding.expiresAt <= now ||
      binding.expiresAt - now > MAX_DELEGATION_MS || !token || token.length > 16384) throw new Error("Invalid delegation.");
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(key), nonce);
  cipher.setAAD(aad(binding));
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return { ...binding, ciphertext: Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString("base64url") };
}
export function unsealDelegation(record: SealedDelegation, key: string, now = Date.now()): string | null {
  if (!Number.isSafeInteger(record.expiresAt) || record.expiresAt <= now ||
      record.expiresAt - now > MAX_DELEGATION_MS || record.ciphertext.length > 23000) return null;
  try {
    const bytes = Buffer.from(record.ciphertext, "base64url");
    if (bytes.length <= 28) return null;
    const decipher = createDecipheriv("aes-256-gcm", keyBytes(key), bytes.subarray(0,12));
    decipher.setAAD(aad(record));
    decipher.setAuthTag(bytes.subarray(12,28));
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
  } catch { return null; }
}
/** Metadata only. These unverified JWT claims MUST be used only after getUser()
 * and an authoritative active-session check; never as proof of identity. */
export function readDelegationClaims(token: string) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1] || token.length > 16384) return null;
    const claims: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!claims || typeof claims !== "object" || !("sub" in claims) || !("session_id" in claims) || !("exp" in claims)) return null;
    const { sub, session_id, exp } = claims;
    if (typeof sub !== "string" || typeof session_id !== "string" || typeof exp !== "number" ||
        !Number.isSafeInteger(exp * 1000) || !/^[0-9a-f-]{36}$/i.test(session_id)) return null;
    return { employeeId: sub, sessionId: session_id, expiresAt: exp * 1000 };
  } catch { return null; }
}
