import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, afterAll, describe, expect, it } from "vitest";

let db: PGlite;
const actor = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const field = "00000000-0000-0000-0000-000000000003";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE TABLE profiles (id uuid PRIMARY KEY, full_name text);
    CREATE TABLE user_roles (user_id uuid, role text);
    CREATE FUNCTION public.can_write(_module text) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role IN ('owner_admin','sales_rep','estimator')) $$;
    CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
    CREATE TABLE opportunities (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, contact_id uuid, company_id uuid, property_id uuid);
    CREATE TABLE projects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text,opportunity_id uuid,contact_id uuid,company_id uuid,property_id uuid);
    CREATE TABLE estimates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),estimate_code text UNIQUE,name text,opportunity_id uuid,contact_id uuid,company_id uuid,property_id uuid,created_by uuid,is_archived boolean DEFAULT false);
    CREATE TABLE estimate_versions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),estimate_id uuid REFERENCES estimates(id),version_number integer,status text,created_by uuid,created_at timestamptz DEFAULT now(),selling_price numeric DEFAULT 0, UNIQUE(estimate_id,version_number));
    CREATE TABLE assistant_conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid,title text,context_type text,context_id uuid);
    GRANT USAGE ON SCHEMA public,auth TO authenticated;
    GRANT SELECT ON profiles,opportunities,projects TO authenticated;
    GRANT SELECT,INSERT ON estimates,estimate_versions,assistant_conversations TO authenticated;
    GRANT UPDATE ON estimate_versions TO authenticated;
    ALTER TABLE assistant_conversations ENABLE ROW LEVEL SECURITY;
    CREATE POLICY own_read ON assistant_conversations FOR SELECT TO authenticated USING(owner_id=auth.uid());
    CREATE POLICY own_insert ON assistant_conversations FOR INSERT TO authenticated WITH CHECK(owner_id=auth.uid());
  `);
  await db.exec(readFileSync(new URL("../../../drizzle/migrations/0017_saved_bid_sessions.sql", import.meta.url), "utf8"));
  await db.query("INSERT INTO profiles(id) VALUES ($1),($2),($3)", [actor,other,field]);
  await db.query("INSERT INTO user_roles VALUES ($1,'owner_admin'),($2,'sales_rep'),($3,'field')", [actor,other,field]);
}, 30000);
beforeEach(async () => {
  await db.exec("RESET ROLE; TRUNCATE bid_sessions,assistant_conversations,estimate_versions,estimates,projects,opportunities CASCADE;");
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [actor]);
  await db.exec("SET ROLE authenticated;");
});
afterAll(async () => { await db?.close(); });

async function start(name = "Los Altos test") {
  const result = await db.query<{ session_id:string; conversation_id:string; estimate_id:string; version_id:string }>("SELECT * FROM start_bid_session(_name:=$1)", [name]);
  const row = result.rows[0];
  if (!row) throw new Error("No session returned");
  return row;
}

describe("saved bid sessions database rules", () => {
  it("creates one linked Draft and returns the same conversation on reopen", async () => {
    const first = await start();
    const reopened = await db.query("SELECT * FROM start_bid_session(_version_id:=$1)", [first.version_id]);
    expect(reopened.rows[0]).toEqual(first);
    expect((await db.query("SELECT status,selling_price FROM estimate_versions")).rows).toEqual([{status:"DRAFT",selling_price:"0"}]);
    expect((await db.query("SELECT context_id FROM assistant_conversations")).rows).toEqual([{context_id:first.version_id}]);
  });
  it("denies field staff starting bids while preserving metadata read access", async () => {
    await start();
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [field]);
    expect((await db.query("SELECT id FROM bid_sessions")).rows).toHaveLength(1);
    await expect(start()).rejects.toThrow("permission");
  });
  it("keeps another teammate's transcript private and gives sales their own conversation", async () => {
    const first = await start();
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [other]);
    expect((await db.query("SELECT id FROM assistant_conversations")).rows).toHaveLength(0);
    const result = await db.query<{conversation_id:string;version_id:string}>("SELECT * FROM start_bid_session(_version_id:=$1)", [first.version_id]);
    expect(result.rows[0]?.version_id).toBe(first.version_id);
    expect(result.rows[0]?.conversation_id).not.toBe(first.conversation_id);
  });
  it("preserves Approved versions and refuses starting a new chat against one", async () => {
    const first = await start();
    await db.exec("RESET ROLE");
    await db.query("UPDATE estimate_versions SET status='APPROVED',selling_price=246735.90 WHERE id=$1", [first.version_id]);
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [other]);
    await db.exec("SET ROLE authenticated");
    await expect(db.query("SELECT * FROM start_bid_session(_version_id:=$1)", [first.version_id])).rejects.toThrow("locked");
    expect((await db.query("SELECT status,selling_price FROM estimate_versions")).rows).toEqual([{status:"APPROVED",selling_price:"246735.90"}]);
  });
  it("pauses and closes without removing the saved chat or draft", async () => {
    const first = await start();
    await db.query("UPDATE bid_sessions SET status='PAUSED' WHERE id=$1", [first.session_id]);
    await db.query("UPDATE bid_sessions SET status='CLOSED' WHERE id=$1", [first.session_id]);
    expect((await db.query("SELECT status FROM bid_sessions")).rows).toEqual([{status:"CLOSED"}]);
    expect((await db.query("SELECT id FROM assistant_conversations")).rows).toHaveLength(1);
    expect((await db.query("SELECT status FROM estimate_versions")).rows).toEqual([{status:"DRAFT"}]);
  });
  it("reuses the same Draft and conversation when started again from an opportunity", async () => {
    await db.exec("RESET ROLE");
    const inserted = await db.query<{id:string}>("INSERT INTO opportunities(name) VALUES ('Los Altos opportunity') RETURNING id");
    const opportunity = inserted.rows[0]?.id;
    if (!opportunity) throw new Error("Missing opportunity fixture");
    await db.exec("SET ROLE authenticated");
    const first = await db.query("SELECT * FROM start_bid_session(_opportunity_id:=$1)", [opportunity]);
    const second = await db.query("SELECT * FROM start_bid_session(_opportunity_id:=$1)", [opportunity]);
    expect(second.rows).toEqual(first.rows);
    expect((await db.query("SELECT id FROM estimates")).rows).toHaveLength(1);
    expect((await db.query("SELECT opportunity_id FROM bid_sessions")).rows).toEqual([{opportunity_id:opportunity}]);
  });
  it("reuses a saved project bid even when the project has no opportunity", async () => {
    await db.exec("RESET ROLE");
    const inserted = await db.query<{id:string}>("INSERT INTO projects(name) VALUES ('Los Altos project') RETURNING id");
    const project = inserted.rows[0]?.id;
    if (!project) throw new Error("Missing project fixture");
    await db.exec("SET ROLE authenticated");
    const first = await db.query("SELECT * FROM start_bid_session(_project_id:=$1)", [project]);
    const second = await db.query("SELECT * FROM start_bid_session(_project_id:=$1)", [project]);
    expect(second.rows).toEqual(first.rows);
    expect((await db.query("SELECT project_id FROM bid_sessions")).rows).toEqual([{project_id:project}]);
  });
});