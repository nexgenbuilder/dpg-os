import type { DelegationStore } from "./delegation.server";
import type { SealedDelegation } from "./delegation-crypto.server";
import type { AgentConnection, AgentCredentialRecord, ConnectionRecord, ConnectionStore } from "./connections.server";
import type { AuditSink } from "./executor.server";

/** Inject a metadata-only DB driver. Never use the portal's service-role client.
 * The transaction callback must roll back all statements if it throws. */
export interface MetadataSql {
  query<T extends object>(statement: string, parameters: readonly (string | number | null | readonly string[])[]): Promise<readonly T[]>;
}
export interface MetadataDatabase extends MetadataSql {
  transaction<T>(run: (tx: MetadataSql) => Promise<T>): Promise<T>;
}
type ConnectionRow = {
  id: string; employee_id: string; provider: AgentConnection["provider"]; label: string;
  scopes: string[]; status: AgentConnection["status"]; expires_ms: string | number; revision: number;
};
type JoinedRow = ConnectionRow & {
  credential_id: string; digest: string; credential_expires_ms: string | number;
  revoked_ms: string | number | null;
};
const CONNECTION_FIELDS = "c.id,c.employee_id,c.provider,c.label,c.scopes,c.status,extract(epoch from c.expires_at)*1000 as expires_ms,c.revision";
const PREFIX = "dpg_agent_private";
const timestamp = (ms: number) => new Date(ms).toISOString();

function decodeConnection(row: ConnectionRow): AgentConnection {
  return { id: row.id, employeeId: row.employee_id, provider: row.provider, label: row.label,
    scopes: row.scopes, status: row.status, expiresAt: Number(row.expires_ms), revision: row.revision };
}
async function insertCredential(tx: MetadataSql, credential: AgentCredentialRecord) {
  if (credential.revokedAt !== null) throw new Error("Cannot issue a revoked credential.");
  await tx.query(`insert into ${PREFIX}.credentials(id,connection_id,digest,expires_at)
    values ($1,$2,$3,$4::timestamptz) returning id`,
    [credential.id, credential.connectionId, credential.digest, timestamp(credential.expiresAt)]);
}
export function createPersistentConnectionStore(db: MetadataDatabase): ConnectionStore {
  return {
    async create({ connection: c, credential }: ConnectionRecord) {
      if (credential.connectionId !== c.id || credential.expiresAt > c.expiresAt || c.status !== "active") throw new Error("Invalid connection record.");
      await db.transaction(async tx => {
        await tx.query(`insert into ${PREFIX}.connections(id,employee_id,provider,label,scopes,status,expires_at,revision)
          values ($1,$2,$3,$4,$5::text[],$6,$7::timestamptz,$8) returning id`,
          [c.id,c.employeeId,c.provider,c.label,c.scopes,c.status,timestamp(c.expiresAt),c.revision]);
        await insertCredential(tx, credential);
      });
    },
    async findByCredentialId(id) {
      const rows = await db.query<JoinedRow>(`select ${CONNECTION_FIELDS},
        k.id as credential_id,k.digest,extract(epoch from k.expires_at)*1000 as credential_expires_ms,
        extract(epoch from k.revoked_at)*1000 as revoked_ms
        from ${PREFIX}.credentials k join ${PREFIX}.connections c on c.id=k.connection_id
        where k.id=$1`, [id]);
      const r = rows[0];
      return r ? { connection: decodeConnection(r), credential: {
        id: r.credential_id, connectionId: r.id, digest: r.digest, expiresAt: Number(r.credential_expires_ms),
        revokedAt: r.revoked_ms === null ? null : Number(r.revoked_ms),
      } } : null;
    },
    async findByConnectionId(id) {
      const rows = await db.query<ConnectionRow>(`select ${CONNECTION_FIELDS} from ${PREFIX}.connections c where c.id=$1`, [id]);
      return rows[0] ? decodeConnection(rows[0]) : null;
    },
    async revoke(id, employeeId, revision, now) {
      return db.transaction(async tx => {
        const rows = await tx.query<{id: string}>(`update ${PREFIX}.connections set status='revoked',revision=revision+1
          where id=$1 and employee_id=$2 and revision=$3 and status<>'revoked' returning id`, [id,employeeId,revision]);
        if (!rows.length) return false;
        await tx.query(`delete from ${PREFIX}.delegations where connection_id=$1`, [id]);
        await tx.query(`update ${PREFIX}.credentials set revoked_at=$2::timestamptz
          where connection_id=$1 and revoked_at is null returning id`, [id,timestamp(now)]);
        return true;
      });
    },
    async rotate(id, employeeId, revision, credential, now) {
      if (credential.connectionId !== id || credential.expiresAt <= now || credential.revokedAt !== null) return false;
      return db.transaction(async tx => {
        const rows = await tx.query<{id: string}>(`update ${PREFIX}.connections set revision=revision+1
          where id=$1 and employee_id=$2 and revision=$3 and status='active'
          and expires_at>greatest($4::timestamptz,now()) and expires_at >= $5::timestamptz returning id`,
          [id,employeeId,revision,timestamp(now),timestamp(credential.expiresAt)]);
        if (!rows.length) return false;
        await tx.query(`delete from ${PREFIX}.delegations where connection_id=$1`, [id]);
        await tx.query(`update ${PREFIX}.credentials set revoked_at=$2::timestamptz
          where connection_id=$1 and revoked_at is null returning id`, [id,timestamp(now)]);
        await insertCredential(tx, credential);
        return true;
      });
    },
  };
}

/** Audit entries contain attribution and state, never tokens, prompts, inputs or customer data. */
export function createPersistentAuditSink(db: MetadataSql): AuditSink {
  return async event => {
    const args = [event.executionId,event.connectionId,event.employeeId,event.operation,event.phase];
    const rows = await db.query<{id: string}>(`insert into ${PREFIX}.execution_events(execution_id,connection_id,employee_id,operation,phase)
      select $1::uuid,$2::uuid,$3::uuid,$4,$5 where
      ($5='started' and exists(select 1 from ${PREFIX}.connections where id=$2::uuid
          and employee_id=$3::uuid and status='active' and expires_at>now()))
      or ($5 in ('completed','failed') and exists(select 1 from ${PREFIX}.execution_events
          where execution_id=$1::uuid and connection_id=$2::uuid and employee_id=$3::uuid and operation=$4 and phase='started'))
      returning id`, args);
    if (rows.length !== 1) throw new Error("Audit event was not accepted.");
  };
}

/** Atomic fixed-minute request budget. Database clock is authoritative.
 * Reserve only after authentication; a separate edge/IP limiter is still required. */
export function createPersistentRequestBudget(db: MetadataSql) {
  return async (connectionId: string, employeeId: string) => {
    const rows = await db.query<{request_count: number}>(`insert into ${PREFIX}.request_buckets(connection_id,bucket_start,request_count)
      select id,date_trunc('minute',now()),1 from ${PREFIX}.connections
      where id=$1 and employee_id=$2 and status='active' and expires_at>now()
      on conflict (connection_id,bucket_start) do update set request_count=request_buckets.request_count+1
      where request_buckets.request_count<60 returning request_count`, [connectionId,employeeId]);
    return rows.length === 1;
  };
}

type DelegationRow = { connection_id: string; employee_id: string; session_id: string; ciphertext: string; expires_ms: string | number };

/** Uses the same private metadata store and transaction boundaries as credentials.
 * Connection row lock serializes consent with rotation/revocation. */
export function createPersistentDelegationStore(db: MetadataDatabase): DelegationStore {
  return {
    async save(record, expectedRevision) {
      return db.transaction(async tx => {
        const allowed = await tx.query<{id: string}>(`select id from ${PREFIX}.connections
          where id=$1 and employee_id=$2 and revision=$3 and status='active'
          and expires_at>= $4::timestamptz and $4::timestamptz>now()
          and $4::timestamptz<=now()+interval '15 minutes' for update`,
          [record.connectionId,record.employeeId,expectedRevision,timestamp(record.expiresAt)]);
        if (allowed.length !== 1) return false;
        const rows = await tx.query<{connection_id: string}>(`insert into ${PREFIX}.delegations
          (connection_id,employee_id,session_id,connection_revision,ciphertext,expires_at)
          values ($1,$2,$3,$4,$5,$6::timestamptz)
          on conflict(connection_id) do update set session_id=excluded.session_id,
          connection_revision=excluded.connection_revision,ciphertext=excluded.ciphertext,
          expires_at=excluded.expires_at,updated_at=now()
          where delegations.employee_id=excluded.employee_id returning connection_id`,
          [record.connectionId,record.employeeId,record.sessionId,expectedRevision,record.ciphertext,timestamp(record.expiresAt)]);
        return rows.length === 1;
      });
    },
    async find(connectionId,employeeId) {
      const rows = await db.query<DelegationRow>(`select d.connection_id,d.employee_id,d.session_id,d.ciphertext,
        extract(epoch from d.expires_at)*1000 as expires_ms from ${PREFIX}.delegations d
        join ${PREFIX}.connections c on c.id=d.connection_id and c.employee_id=d.employee_id
        where d.connection_id=$1 and d.employee_id=$2 and d.expires_at>now()
        and c.expires_at>now() and c.status='active' and c.revision=d.connection_revision`,[connectionId,employeeId]);
      const row = rows[0];
      if (!row) return null;
      const result: SealedDelegation = { connectionId:row.connection_id,employeeId:row.employee_id,
        sessionId:row.session_id,ciphertext:row.ciphertext,expiresAt:Number(row.expires_ms) };
      return result;
    },
  };
}
export async function purgeExpiredDelegations(db: MetadataSql) {
  const rows = await db.query<{connection_id: string}>(`delete from ${PREFIX}.delegations
    where expires_at<=now() returning connection_id`,[]);
  return rows.length;
}
