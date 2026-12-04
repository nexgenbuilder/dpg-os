import { describe, expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { sealDelegation, unsealDelegation, readDelegationClaims, MAX_DELEGATION_MS } from "./delegation-crypto.server";
const key = randomBytes(32).toString("hex");
const now = Date.now();
const binding = { connectionId: randomUUID(), employeeId: randomUUID(), sessionId: randomUUID(), expiresAt: now + 60000 };
describe("short-lived connection-bound delegation", () => {
  it("round trips a token without retaining plaintext", () => {
    const sealed = sealDelegation("synthetic.jwt.token", binding, key, now);
    expect(JSON.stringify(sealed)).not.toContain("synthetic.jwt.token");
    expect(unsealDelegation(sealed, key, now)).toBe("synthetic.jwt.token");
  });
  it("rejects wrong keys, modified attribution, tampering and expiry", () => {
    const sealed = sealDelegation("synthetic.jwt.token", binding, key, now);
    for (const changed of [{ ...sealed, connectionId: randomUUID() }, { ...sealed, employeeId: randomUUID() }, { ...sealed, sessionId: randomUUID() }, { ...sealed, expiresAt: now + 90000 }, { ...sealed, ciphertext: "corrupted" }]) {
      expect(unsealDelegation(changed, key, now)).toBeNull();
    }
    expect(unsealDelegation(sealed, randomBytes(32).toString("hex"), now)).toBeNull();
    expect(unsealDelegation(sealed, key, binding.expiresAt)).toBeNull();
    expect(() => sealDelegation("token", {...binding, expiresAt: now+MAX_DELEGATION_MS+1},key,now)).toThrow();
  });
  it("parses claims as metadata only and rejects malformed tokens", () => {
    const jwt = "header." + Buffer.from(JSON.stringify({ sub: binding.employeeId, session_id: binding.sessionId, exp: Math.floor(binding.expiresAt/1000) })).toString("base64url") + ".signature";
    expect(readDelegationClaims(jwt)?.employeeId).toBe(binding.employeeId);
    expect(readDelegationClaims("not-a-jwt")).toBeNull();
  });
});
