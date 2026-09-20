import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

let db: PGlite;
const actor = "00000000-0000-0000-0000-000000000001";
let estimate: string, version: string, scope: string, line: string;
async function id(sql: string, values: unknown[] = []) {
  return (await db.query<{ id: string }>(sql, values)).rows[0]!.id;
}
async function snapshot(versionId: string) {
  const v = (await db.query("SELECT * FROM estimate_versions WHERE id=$1", [versionId])).rows;
  const scopes = (
    await db.query("SELECT * FROM estimate_scopes WHERE version_id=$1 ORDER BY id", [versionId])
  ).rows;
  const lines = (
    await db.query(
      "SELECT l.* FROM estimate_cost_lines l JOIN estimate_scopes s ON s.id=l.scope_id WHERE s.version_id=$1 ORDER BY l.id",
      [versionId],
    )
  ).rows;
  const factors = (
    await db.query("SELECT * FROM estimate_factor_applications WHERE version_id=$1 ORDER BY id", [
      versionId,
    ])
  ).rows;
  return JSON.stringify({ v, scopes, lines, factors });
}
async function approve() {
  await db.query("UPDATE estimate_versions SET status='IN_REVIEW' WHERE id=$1", [version]);
  await db.query("UPDATE estimate_versions SET status='APPROVED' WHERE id=$1", [version]);
}

beforeAll(async () => {
  db = new PGlite();
  // Minimal pre-estimating schema. The actual Sprint 13–15 SQL is executed below.
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE TYPE app_role AS ENUM ('owner_admin','sales_rep','business_development','project_manager','accounting','field');
    CREATE TYPE project_type AS ENUM ('DRIVEWAY','PATIO');
    CREATE TABLE profiles (id uuid PRIMARY KEY);
    CREATE TABLE contacts (id uuid PRIMARY KEY);
    CREATE TABLE companies (id uuid PRIMARY KEY);
    CREATE TABLE opportunities (id uuid PRIMARY KEY);
    CREATE TABLE projects (id uuid PRIMARY KEY);
    CREATE TABLE suppliers (id uuid PRIMARY KEY);
    CREATE TABLE inventory_items (id uuid PRIMARY KEY);
    CREATE TABLE inventory_locations (id uuid PRIMARY KEY);
    CREATE TABLE user_roles (user_id uuid, role app_role);
    CREATE TABLE audit_events (id uuid DEFAULT gen_random_uuid(), actor_id uuid, action text, record_type text, record_id uuid, record_label text, previous_value text, new_value text);
    GRANT USAGE ON SCHEMA public, auth TO authenticated;
    GRANT SELECT ON user_roles TO authenticated;
    GRANT INSERT ON audit_events TO authenticated;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
  `);
  for (const file of [
    "0000_add_estimator_role",
    "0001_estimating_foundation_part1",
    "0002_estimating_foundation_part2",
    "0003_sprint15_integrity",
    "0004_proposal_branding_snapshot",
  ]) {
    await db.exec(
      readFileSync(new URL(`../../../drizzle/migrations/${file}.sql`, import.meta.url), "utf8"),
    );
  }
  await db.query("INSERT INTO profiles VALUES ($1);", [actor]);
  await db.query("INSERT INTO user_roles VALUES ($1, 'estimator');", [actor]);
}, 30000);

beforeEach(async () => {
  await db.exec("RESET ROLE; TRUNCATE estimates, audit_events CASCADE;");
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [actor]);
  estimate = await id(
    "INSERT INTO estimates(estimate_code,name) VALUES ('DPG-TEST','Los Altos acceptance fixture') RETURNING id",
  );
  version = await id(
    "INSERT INTO estimate_versions(estimate_id,version_number,selling_price,projected_cost,projected_profit,projected_margin,projected_markup) VALUES ($1,1,200000,149082.72,50917.28,25.46,34.15) RETURNING id",
    [estimate],
  );
  scope = await id(
    "INSERT INTO estimate_scopes(version_id,name,quantity,commercial_class,is_selected) VALUES ($1,'Optional patio',2400,'OPTIONAL',true) RETURNING id",
    [version],
  );
  line = await id(
    "INSERT INTO estimate_cost_lines(scope_id,line_type,description,quantity,unit_cost,waste_factor,rate_snapshot) VALUES ($1,'MATERIAL','Pavers',2400,5.15,0.08,'{\"unit_cost\":5.15,\"vendor\":\"Original vendor\"}') RETURNING id",
    [scope],
  );
  await db.query(
    "INSERT INTO estimate_factor_applications(version_id,cost_line_id,name,value) VALUES ($1,$2,'Line factor',5)",
    [version, line],
  );
});
afterAll(async () => {
  await db?.close();
});

describe("actual PostgreSQL estimate integrity", () => {
  it("persists selected options and audit entries", async () => {
    expect(
      (
        await db.query<{ is_selected: boolean }>(
          "SELECT is_selected FROM estimate_scopes WHERE id=$1",
          [scope],
        )
      ).rows[0]!.is_selected,
    ).toBe(true);
    await db.query("UPDATE estimate_scopes SET is_selected=false WHERE id=$1", [scope]);
    const audit = (
      await db.query<{ previous_value: string; new_value: string }>(
        "SELECT previous_value,new_value FROM audit_events WHERE action='ESTIMATE_COMPONENT_UPDATE'",
      )
    ).rows[0]!;
    expect(JSON.parse(audit.previous_value).is_selected).toBe(true);
    expect(JSON.parse(audit.new_value).is_selected).toBe(false);
  });

  it("prevents unlocking, deleting, moving or editing an approved snapshot", async () => {
    const draft = await id(
      "INSERT INTO estimate_versions(estimate_id,version_number) VALUES ($1,2) RETURNING id",
      [estimate],
    );
    const draftScope = await id(
      "INSERT INTO estimate_scopes(version_id,name) VALUES ($1,'Draft') RETURNING id",
      [draft],
    );
    await approve();
    const before = await snapshot(version);
    await expect(
      db.query("UPDATE estimate_versions SET status='DRAFT' WHERE id=$1", [version]),
    ).rejects.toThrow(/transition/);
    await expect(
      db.query("UPDATE estimate_versions SET notes='changed' WHERE id=$1", [version]),
    ).rejects.toThrow(/snapshot/);
    await expect(
      db.query("UPDATE estimate_scopes SET is_selected=false WHERE id=$1", [scope]),
    ).rejects.toThrow(/locked/);
    await expect(
      db.query("UPDATE estimate_scopes SET version_id=$1 WHERE id=$2", [draft, scope]),
    ).rejects.toThrow(/move/);
    await expect(
      db.query("UPDATE estimate_cost_lines SET scope_id=$1 WHERE id=$2", [draftScope, line]),
    ).rejects.toThrow(/move/);
    await expect(db.query("DELETE FROM estimate_versions WHERE id=$1", [version])).rejects.toThrow(
      /deleted/,
    );
    await expect(db.query("DELETE FROM estimates WHERE id=$1", [estimate])).rejects.toThrow();
    expect(await snapshot(version)).toBe(before);
  });

  it("keeps accepted estimates permanently locked while allowing normal lifecycle transitions", async () => {
    await approve();
    await db.query("UPDATE estimate_versions SET status='SENT' WHERE id=$1", [version]);
    await db.query("UPDATE estimate_versions SET status='ACCEPTED' WHERE id=$1", [version]);
    await expect(
      db.query("UPDATE estimate_versions SET status='SUPERSEDED' WHERE id=$1", [version]),
    ).rejects.toThrow();
    await expect(
      db.query("UPDATE estimate_versions SET accepted_at=now() WHERE id=$1", [version]),
    ).rejects.toThrow(/permanently locked/);
    await expect(
      db.query("UPDATE estimate_cost_lines SET unit_cost=99 WHERE id=$1", [line]),
    ).rejects.toThrow(/locked/);
  });

  it("rejects cross-version factor references and invalid quantities", async () => {
    const other = await id(
      "INSERT INTO estimate_versions(estimate_id,version_number) VALUES ($1,2) RETURNING id",
      [estimate],
    );
    await expect(
      db.query(
        "INSERT INTO estimate_factor_applications(version_id,cost_line_id,name) VALUES ($1,$2,'Wrong version')",
        [other, line],
      ),
    ).rejects.toThrow(/same estimate version/);
    await expect(
      db.query("UPDATE estimate_cost_lines SET quantity=-1 WHERE id=$1", [line]),
    ).rejects.toThrow(/estimate_line_inputs_valid/);
    await expect(
      db.query("UPDATE estimate_cost_lines SET unit_cost='NaN' WHERE id=$1", [line]),
    ).rejects.toThrow(/estimate_line_inputs_valid/);
    await db.query("UPDATE estimate_versions SET status='IN_REVIEW',selling_price=0 WHERE id=$1", [
      version,
    ]);
    await expect(
      db.query("UPDATE estimate_versions SET status='APPROVED' WHERE id=$1", [version]),
    ).rejects.toThrow(/positive selling price/);
  });

  it("atomically clones all inputs, factors, selections and totals while preserving the source", async () => {
    await approve();
    const before = await snapshot(version);
    await db.exec("SET ROLE authenticated");
    const revision = await id("SELECT clone_estimate_revision($1,'Updated quantity') AS id", [
      version,
    ]);
    await db.exec("RESET ROLE");
    const cloned = (
      await db.query<{ status: string; projected_cost: string; source_version_id: string }>(
        "SELECT * FROM estimate_versions WHERE id=$1",
        [revision],
      )
    ).rows[0]!;
    expect(cloned.status).toBe("DRAFT");
    expect(Number(cloned.projected_cost)).toBe(149082.72);
    expect(cloned.source_version_id).toBe(version);
    const newScope = (
      await db.query<{ id: string; is_selected: boolean }>(
        "SELECT * FROM estimate_scopes WHERE version_id=$1",
        [revision],
      )
    ).rows[0]!;
    expect(newScope.id).not.toBe(scope);
    expect(newScope.is_selected).toBe(true);
    const newLine = (
      await db.query<{ id: string; rate_snapshot: unknown }>(
        "SELECT * FROM estimate_cost_lines WHERE scope_id=$1",
        [newScope.id],
      )
    ).rows[0]!;
    expect(newLine.rate_snapshot).toEqual({ unit_cost: 5.15, vendor: "Original vendor" });
    const factor = (
      await db.query<{ cost_line_id: string }>(
        "SELECT cost_line_id FROM estimate_factor_applications WHERE version_id=$1",
        [revision],
      )
    ).rows[0]!;
    expect(factor.cost_line_id).toBe(newLine.id);
    await db.query("UPDATE estimate_cost_lines SET quantity=2600 WHERE id=$1", [newLine.id]);
    expect(await snapshot(version)).toBe(before);
  });

  it("rolls back the entire revision if a cost-line copy fails", async () => {
    await db.exec(`CREATE FUNCTION fail_test_clone() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Simulated copy failure'; END $$;
      CREATE TRIGGER fail_test_clone BEFORE INSERT ON estimate_cost_lines FOR EACH ROW EXECUTE FUNCTION fail_test_clone();`);
    try {
      const before = await snapshot(version);
      await expect(
        db.query("SELECT clone_estimate_revision($1,'Failure check')", [version]),
      ).rejects.toThrow(/Simulated copy failure/);
      expect((await db.query("SELECT id FROM estimate_versions")).rows).toHaveLength(1);
      expect(await snapshot(version)).toBe(before);
    } finally {
      await db.exec(
        "DROP TRIGGER fail_test_clone ON estimate_cost_lines; DROP FUNCTION fail_test_clone();",
      );
    }
  });

  it("requires write permission and a revision reason", async () => {
    await expect(db.query("SELECT clone_estimate_revision($1,'')", [version])).rejects.toThrow(
      /reason/,
    );
    await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [
      "00000000-0000-0000-0000-000000000002",
    ]);
    await db.exec("SET ROLE authenticated");
    await expect(
      db.query("SELECT clone_estimate_revision($1,'Denied')", [version]),
    ).rejects.toThrow(/permission/);
    await db.exec("RESET ROLE");
  });

  it("preserves an estimate's captured rate when a vendor publishes a new rate", async () => {
    const vendor = await id("INSERT INTO vendors(name) VALUES ('Fixture vendor') RETURNING id");
    const material = await id(
      "INSERT INTO materials(name,default_unit_cost) VALUES ('Fixture pavers',5.15) RETURNING id",
    );
    await db.query(
      "INSERT INTO vendor_material_rates(vendor_id,material_id,unit_code,cost_per_unit) VALUES ($1,$2,'SQFT',5.15)",
      [vendor, material],
    );
    await db.query("UPDATE estimate_cost_lines SET vendor_id=$1,material_id=$2 WHERE id=$3", [
      vendor,
      material,
      line,
    ]);
    await approve();
    const before = await snapshot(version);
    await db.query(
      "INSERT INTO vendor_material_rates(vendor_id,material_id,unit_code,cost_per_unit) VALUES ($1,$2,'SQFT',5.45)",
      [vendor, material],
    );
    await db.query("UPDATE materials SET default_unit_cost=5.45 WHERE id=$1", [material]);
    expect(await snapshot(version)).toBe(before);
    expect(
      (await db.query("SELECT id FROM vendor_material_rates WHERE material_id=$1", [material]))
        .rows,
    ).toHaveLength(2);
  });

  it("allows deliberate deletion of an editable draft and its children", async () => {
    await db.query("DELETE FROM estimate_versions WHERE id=$1", [version]);
    expect((await db.query("SELECT id FROM estimate_scopes")).rows).toHaveLength(0);
    expect((await db.query("SELECT id FROM estimate_cost_lines")).rows).toHaveLength(0);
  });
  it("locks approval branding and preserves it when a revision changes branding", async () => {
    const branding = JSON.stringify({
      company_name: "DPG Original",
      logo_url: "/original.png",
      terms: "Original terms",
    });
    await db.query("UPDATE estimate_versions SET status='IN_REVIEW' WHERE id=$1", [version]);
    await db.query(
      "UPDATE estimate_versions SET status='APPROVED',proposal_branding=$2::jsonb WHERE id=$1",
      [version, branding],
    );
    const before = await snapshot(version);
    await expect(
      db.query("UPDATE estimate_versions SET proposal_branding='{}' WHERE id=$1", [version]),
    ).rejects.toThrow(/snapshot/);
    const revised = await id("SELECT clone_estimate_revision($1,'Branding update') AS id", [
      version,
    ]);
    await db.query("UPDATE estimate_versions SET status='IN_REVIEW' WHERE id=$1", [revised]);
    await db.query(
      "UPDATE estimate_versions SET status='APPROVED',proposal_branding=$2::jsonb WHERE id=$1",
      [revised, JSON.stringify({ company_name: "DPG New", logo_url: "/new.png" })],
    );
    expect(await snapshot(version)).toBe(before);
  });

  it("archives and restores catalogs without altering captured estimate prices", async () => {
    const vendor = await id("INSERT INTO vendors(name) VALUES ('Archive vendor') RETURNING id");
    const material = await id(
      "INSERT INTO materials(name,default_unit_cost) VALUES ('Archive pavers',5.15) RETURNING id",
    );
    const laborClass = await id(
      "INSERT INTO labor_classes(name,default_rate) VALUES ('Archive crew',280) RETURNING id",
    );
    const sub = await id("INSERT INTO subcontractors(name) VALUES ('Archive sub') RETURNING id");
    await db.query("UPDATE estimate_cost_lines SET material_id=$1,vendor_id=$2 WHERE id=$3", [
      material,
      vendor,
      line,
    ]);
    await db.query(
      "INSERT INTO estimate_cost_lines(scope_id,line_type,description,labor_class_id,unit_cost,burden_factor) VALUES ($1,'LABOR','Crew',$2,280,0.18)",
      [scope, laborClass],
    );
    await db.query(
      "INSERT INTO estimate_cost_lines(scope_id,line_type,description,subcontractor_id,unit_cost) VALUES ($1,'SUBCONTRACT','Sub',$2,1000)",
      [scope, sub],
    );
    await db.query("INSERT INTO labor_rates(labor_class_id,rate) VALUES ($1,280)", [laborClass]);
    await approve();
    const before = await snapshot(version);
    await db.query("INSERT INTO labor_rates(labor_class_id,rate) VALUES ($1,350)", [laborClass]);
    for (const archived of [true, false]) {
      await db.query("UPDATE materials SET is_active=$1 WHERE id=$2", [!archived, material]);
      await db.query("UPDATE vendors SET is_active=$1 WHERE id=$2", [!archived, vendor]);
      await db.query("UPDATE labor_classes SET is_active=$1 WHERE id=$2", [!archived, laborClass]);
      await db.query("UPDATE subcontractors SET status=$1 WHERE id=$2", [
        archived ? "INACTIVE" : "ACTIVE",
        sub,
      ]);
      expect(await snapshot(version)).toBe(before);
    }
    const current = await db.query<{ rate: string }>(
      "SELECT rate FROM labor_rates WHERE labor_class_id=$1 AND is_current",
      [laborClass],
    );
    expect(current.rows).toHaveLength(1);
    expect(Number(current.rows[0]!.rate)).toBe(350);
  });
});
