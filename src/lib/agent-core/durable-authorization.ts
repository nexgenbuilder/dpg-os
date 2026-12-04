/** Durable consent is not a browser session, access token or credential.
 * These records must be loaded from trusted storage, never agent arguments.
 * No expiration of consent by inactivity; explicit revocation or a changed
 * security revision requires a new authorization. */
export type DurableConsent = {
  connectionId: string;
  employeeId: string;
  securityRevision: number;
  scopes: readonly string[];
  grantedAt: number;
  revokedAt: number | null;
};
export type DurableConnection = {
  id: string;
  employeeId: string;
  revision: number;
  status: "active" | "suspended" | "revoked";
  scopes: readonly string[];
};
export type CurrentEmployee = {
  userId: string;
  active: boolean;
  enrolled: boolean;
  allowedScopes: readonly string[];
};
export const MAX_ACCESS_LEASE_MS = 5 * 60 * 1000;
export type DurableAccessLease = {
  connectionId: string;
  employeeId: string;
  securityRevision: number;
  scopes: readonly string[];
  issuedAt: number;
  expiresAt: number;
};
function validRevision(n: number) { return Number.isSafeInteger(n) && n > 0; }
function validTime(n: number) { return Number.isSafeInteger(n) && n >= 0; }
function normalized(scopes: readonly string[]) { return [...new Set(scopes)].sort(); }
/** Evaluate fresh employee authorization and intersect all three scope sets.
 * Credential authentication, deployment-reviewed operations and database RLS
 * remain independent mandatory checks; this is not a bearer-token validator. */
export function evaluateDurableConsent(consent: DurableConsent, connection: DurableConnection, employee: CurrentEmployee, now: number): DurableAccessLease | null {
  if (!validTime(now) || !validTime(consent.grantedAt) || consent.grantedAt > now ||
      !validRevision(connection.revision) || consent.securityRevision !== connection.revision ||
      !connection.id || !connection.employeeId || consent.revokedAt !== null || connection.status !== "active" ||
      consent.connectionId !== connection.id || consent.employeeId !== connection.employeeId ||
      employee.userId !== connection.employeeId || !employee.active || !employee.enrolled) return null;
  const scopes = normalized(consent.scopes.filter(s => s && connection.scopes.includes(s) && employee.allowedScopes.includes(s)));
  if (!scopes.length || !validTime(now + MAX_ACCESS_LEASE_MS)) return null;
  return { connectionId: connection.id, employeeId: connection.employeeId, securityRevision: connection.revision,
    scopes, issuedAt: now, expiresAt: now + MAX_ACCESS_LEASE_MS };
}
/** Recheck against fresh state before returning business results. In-flight
 * operations require their own database transaction/authorization boundary. */
export function isDurableLeaseCurrent(lease: DurableAccessLease, consent: DurableConsent, connection: DurableConnection, employee: CurrentEmployee, now: number): boolean {
  if (!validTime(lease.issuedAt) || !validTime(lease.expiresAt) || lease.issuedAt > now ||
      lease.issuedAt < consent.grantedAt || lease.expiresAt <= now || lease.expiresAt - lease.issuedAt > MAX_ACCESS_LEASE_MS) return false;
  const current = evaluateDurableConsent(consent, connection, employee, now);
  return !!current && lease.connectionId === current.connectionId && lease.employeeId === current.employeeId &&
    lease.securityRevision === current.securityRevision && lease.scopes.length > 0 &&
    lease.scopes.every(s => current.scopes.includes(s));
}
