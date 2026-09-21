import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  materialUnitKey,
  type MaterialDecision,
  type ReconciliationPreview,
} from "../project-reconciliation";

let db: PGlite;
const actor = "00000000-0000-0000-0000-000000000001";
let estimate: string,
  version: string,
  scope: string,
  line: string,
  legacyProject: string,
  stock: string;
const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
async function id(sql: string, values: unknown[] = []) {
  return (await db.query<{ id: string }>(sql, values)).rows[0]!.id;
}
async function accept() {
  for (const status of ["IN_REVIEW", "APPROVED", "SENT", "ACCEPTED"])
    await db.query("UPDATE estimate_versions SET status=$1 WHERE id=$2", [status, version]);
}
async function award(target?: string) {
  return id("SELECT award_estimate_project($1, $2) AS id", [version, target ?? null]);
}
async function materials(project: string) {
  return (
    await db.query<{
      id: string;
      name: string;
      unit_code: string;
      quantity_required: string;
      quantity_allocated: string;
      quantity_consumed: string;
      unit_cost: string | null;
      responsibility: string;
      revision: number;
      source_kind: string;
      source_line_id: string | null;
      reconciled_to_id: string | null;
      notes: string | null;
    }>("SELECT * FROM project_materials WHERE project_id=$1 ORDER BY name", [project])
  ).rows;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE TYPE app_role AS ENUM ('owner_admin','sales_rep','business_development','project_manager','accounting','field');
    CREATE TYPE project_type AS ENUM ('POOL','DRIVEWAY','LANDSCAPE','PATIO_POOL_DECK','OUTDOOR_KITCHEN','PERGOLA_STRUCTURE','COMPLETE_OUTDOOR_LIVING','OTHER');
    CREATE TYPE project_status AS ENUM ('PRECONSTRUCTION','SCHEDULED','ACTIVE','ON_HOLD','PUNCH_LIST','COMPLETE','CANCELLED');
    CREATE TABLE profiles (id uuid PRIMARY KEY); CREATE TABLE contacts (id uuid PRIMARY KEY); CREATE TABLE companies (id uuid PRIMARY KEY);
    CREATE TABLE relationships (id uuid PRIMARY KEY);
    CREATE TABLE opportunities (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), relationship_id uuid, lead_source text, assigned_to uuid, property_address text, city text);
    CREATE TABLE user_roles (user_id uuid, role app_role);
    CREATE TABLE audit_events (id uuid DEFAULT gen_random_uuid(), actor_id uuid, action text, record_type text, record_id uuid, record_label text, previous_value text, new_value text);
    CREATE TABLE activities (id uuid DEFAULT gen_random_uuid(), related_type text NOT NULL, related_id uuid NOT NULL, activity_type text NOT NULL, title text NOT NULL, actor_id uuid);
    GRANT USAGE ON SCHEMA public, auth TO authenticated;
    GRANT SELECT ON user_roles, profiles, contacts, companies, opportunities, activities TO authenticated;
    GRANT INSERT ON audit_events TO authenticated;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION public.can_write(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at=clock_timestamp(); RETURN NEW; END $$;
  `);
  // Execute the real project and legacy-material table definitions, grants and RLS.
  const projects = read(
    "supabase/migrations/20260917032018_3b592034-21ab-4a19-a815-ad99c7f73cba.sql",
  );
  await db.exec(
    projects.slice(
      projects.indexOf("CREATE TABLE public.projects"),
      projects.indexOf("CREATE TABLE public.project_scopes"),
    ),
  );
  const inventory = read(
    "supabase/migrations/20260917032124_9f23ebf1-8457-4d47-af44-6dff2f8f426c.sql",
  );
  await db.exec(inventory.slice(0, inventory.indexOf("CREATE TABLE public.expenses")));
  for (const file of [
    "0000_add_estimator_role",
    "0001_estimating_foundation_part1",
    "0002_estimating_foundation_part2",
    "0003_sprint15_integrity",
    "0004_proposal_branding_snapshot",
  ])
    await db.exec(read(`drizzle/migrations/${file}.sql`));
  await db.query("INSERT INTO profiles VALUES ($1)", [actor]);
  await db.query("INSERT INTO user_roles VALUES ($1,'estimator')", [actor]);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [actor]);
  legacyProject = await id(
    "INSERT INTO projects(project_code,name) VALUES ('PR-LEGACY','Existing job') RETURNING id",
  );
  stock = await id(
    "INSERT INTO inventory_items(sku,name,unit,quantity_on_hand,quantity_allocated,average_unit_cost) VALUES ('PAVER','Legacy pavers','SQFT',1000,150,99) RETURNING id",
  );
  await db.query(
    "INSERT INTO project_material_requirements(project_id,item_id,material_name,unit,quantity_required) VALUES ($1,$2,'Patio pavers','SQFT',100),($1,$2,'Deck pavers','SQFT',200),($1,$2,'Boxes of pavers','BOX',4)",
    [legacyProject, stock],
  );
  await db.query(
    "INSERT INTO project_inventory_allocations(project_id,item_id,quantity_allocated,quantity_consumed) VALUES ($1,$2,100,25),($1,$2,50,5)",
    [legacyProject, stock],
  );
  await db.exec(read("drizzle/migrations/0005_project_materials_and_award.sql"));
  await db.exec(read("drizzle/migrations/0006_existing_project_reconciliation.sql"));
}, 30000);
beforeEach(async () => {
  await db.exec("BEGIN");
  estimate = await id(
    "INSERT INTO estimates(estimate_code,name) VALUES ('DPG-AWARD','Accepted patio') RETURNING id",
  );
  version = await id(
    "INSERT INTO estimate_versions(estimate_id,version_number,selling_price,projected_cost,projected_profit) VALUES ($1,1,2000,1200,800) RETURNING id",
    [estimate],
  );
  scope = await id(
    "INSERT INTO estimate_scopes(version_id,name,quantity) VALUES ($1,'Patio',100) RETURNING id",
    [version],
  );
  line = await id(
    "INSERT INTO estimate_cost_lines(scope_id,line_type,description,quantity,unit_cost,unit_code,waste_factor,rate_snapshot) VALUES ($1,'MATERIAL','Pavers',100,5,'SQFT',0.1,'{\"vendor\":\"Original vendor\"}') RETURNING id",
    [scope],
  );
  await db.query(
    "INSERT INTO estimate_factor_applications(version_id,name,value) VALUES ($1,'Access adjustment',5)",
    [version],
  );
});
afterEach(async () => {
  await db.exec("ROLLBACK; RESET ROLE;");
});
afterAll(async () => {
  await db?.close();
});

describe("estimate → project → completion PostgreSQL workflow", () => {
  it("carries old allocations only once, keeps distinct units, and does not invent historical prices", async () => {
    const rows = await materials(legacyProject);
    expect(rows).toHaveLength(2);
    const sqft = rows.find((r) => r.unit_code === "SQFT")!;
    expect(Number(sqft.quantity_required)).toBe(300);
    expect(Number(sqft.quantity_allocated)).toBe(150);
    expect(Number(sqft.quantity_consumed)).toBe(30);
    expect(sqft.unit_cost).toBeNull();
    expect(Number(rows.find((r) => r.unit_code === "BOX")!.quantity_allocated)).toBe(0);
    expect((await db.query("SELECT * FROM project_material_requirements")).rows).toHaveLength(3);
  });
  it("requires acceptance before award and creates no partial project", async () => {
    await expect(award()).rejects.toThrow(/Accept the estimate/);
  });
  it("atomically creates the job and frozen budget; repeated awards return the same job", async () => {
    await accept();
    await db.exec("SET ROLE authenticated");
    const project = await award();
    expect(await award()).toBe(project);
    const rows = await materials(project);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0]!.quantity_required)).toBe(110);
    const budget = (
      await db.query<{
        snapshot: { factors: unknown[]; lines: { rate_snapshot: unknown }[] };
        selling_price: string;
      }>("SELECT * FROM project_original_budgets WHERE project_id=$1", [project])
    ).rows[0]!;
    expect(Number(budget.selling_price)).toBe(2000);
    expect(budget.snapshot.factors).toHaveLength(1);
    expect(budget.snapshot.lines[0]!.rate_snapshot).toEqual({ vendor: "Original vendor" });
  });
  it("carries all supplier responsibilities but only included scope quantities", async () => {
    for (const responsibility of ["CUSTOMER", "SUBCONTRACTOR", "OTHER"])
      await db.query(
        "INSERT INTO estimate_cost_lines(scope_id,line_type,description,responsibility,quantity,unit_cost) VALUES ($1,'MATERIAL',$2,$2,5,10)",
        [scope, responsibility],
      );
    for (const [commercial, selected] of [
      ["OPTIONAL", true],
      ["ALTERNATE", false],
      ["EXCLUDED", true],
    ] as const) {
      const s = await id(
        "INSERT INTO estimate_scopes(version_id,name,commercial_class,is_selected) VALUES ($1,$2,$2,$3) RETURNING id",
        [version, commercial, selected],
      );
      await db.query(
        "INSERT INTO estimate_cost_lines(scope_id,line_type,description,quantity,unit_cost) VALUES ($1,'MATERIAL',$2,10,5)",
        [s, commercial],
      );
    }
    await accept();
    const rows = await materials(await award());
    expect(rows.map((r) => r.name).sort()).toEqual([
      "CUSTOMER",
      "OPTIONAL",
      "OTHER",
      "Pavers",
      "SUBCONTRACTOR",
    ]);
  });
  it("blocks changing the original baseline, even through direct project updates", async () => {
    await accept();
    const project = await award();
    await expect(
      db.query("UPDATE projects SET estimated_cost=1 WHERE id=$1", [project]),
    ).rejects.toThrow(/locked/);
  });
  it("blocks budget edits and deletion at the database layer", async () => {
    await accept();
    const project = await award();
    await expect(
      db.query("UPDATE project_original_budgets SET selling_price=1 WHERE project_id=$1", [
        project,
      ]),
    ).rejects.toThrow(/permanently locked/);
  });
  it("prevents deleting a budgeted project and its history", async () => {
    await accept();
    const project = await award();
    await expect(db.query("DELETE FROM projects WHERE id=$1", [project])).rejects.toThrow(
      /foreign key/,
    );
  });
  it("prevents bypassing the award function to insert a forged budget", async () => {
    await db.exec("SET ROLE authenticated");
    await expect(
      db.query(
        "INSERT INTO project_original_budgets(project_id,estimate_id,version_id,selling_price,projected_cost,snapshot) VALUES ($1,$2,$3,1,1,'{}')",
        [legacyProject, estimate, version],
      ),
    ).rejects.toThrow(/permission denied/);
  });
  it("requires both project and estimating permission", async () => {
    await accept();
    await db.query("UPDATE user_roles SET role='field' WHERE user_id=$1", [actor]);
    await db.exec("SET ROLE authenticated");
    await expect(award()).rejects.toThrow(/permissions/);
  });
  it("rolls back the whole handoff when a material copy fails", async () => {
    await accept();
    await db.exec(
      "CREATE FUNCTION fail_award() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Material copy failure'; END $$; CREATE TRIGGER fail_award BEFORE INSERT ON project_materials FOR EACH ROW EXECUTE FUNCTION fail_award(); SAVEPOINT before_award;",
    );
    await expect(award()).rejects.toThrow(/Material copy failure/);
    await db.exec("ROLLBACK TO SAVEPOINT before_award");
    expect((await db.query("SELECT * FROM project_original_budgets")).rows).toHaveLength(0);
    expect((await db.query("SELECT * FROM projects")).rows).toHaveLength(1);
  });
  it("updates project progress without touching warehouse quantities or captured prices", async () => {
    await accept();
    const project = await award();
    const material = (await materials(project))[0]!;
    await db.exec("SET ROLE authenticated");
    const changed = await db.query(
      "UPDATE project_materials SET quantity_allocated=110, quantity_consumed=40 WHERE id=$1 AND revision=0 RETURNING id",
      [material.id],
    );
    expect(changed.rows).toHaveLength(1);
    expect(
      (
        await db.query(
          "UPDATE project_materials SET quantity_consumed=10 WHERE id=$1 AND revision=0 RETURNING id",
          [material.id],
        )
      ).rows,
    ).toHaveLength(0);
    const stored = (await materials(project))[0]!;
    expect(stored.revision).toBe(1);
    expect(Number(stored.unit_cost)).toBe(5);
    const stockRow = (
      await db.query<{ quantity_on_hand: string; quantity_allocated: string }>(
        "SELECT * FROM inventory_items WHERE id=$1",
        [stock],
      )
    ).rows[0]!;
    expect(Number(stockRow.quantity_on_hand)).toBe(1000);
    expect(Number(stockRow.quantity_allocated)).toBe(150);
  });
  it("rejects usage above allocation", async () => {
    await accept();
    const row = (await materials(await award()))[0]!;
    await expect(
      db.query(
        "UPDATE project_materials SET quantity_allocated=1,quantity_consumed=2 WHERE id=$1",
        [row.id],
      ),
    ).rejects.toThrow(/project_material_quantities_valid/);
  });
  it("prevents rewriting captured material rates", async () => {
    await accept();
    const row = (await materials(await award()))[0]!;
    await expect(
      db.query("UPDATE project_materials SET unit_cost=99 WHERE id=$1", [row.id]),
    ).rejects.toThrow(/cannot change/);
  });
  it("freezes material progress when the project completes and allows an explicit reopen", async () => {
    await accept();
    const project = await award();
    const row = (await materials(project))[0]!;
    await db.query("UPDATE projects SET status='COMPLETE' WHERE id=$1", [project]);
    await db.exec("SAVEPOINT closed");
    await expect(
      db.query("UPDATE project_materials SET quantity_allocated=110 WHERE id=$1", [row.id]),
    ).rejects.toThrow(/closed/);
    await db.exec("ROLLBACK TO SAVEPOINT closed");
    await db.query("UPDATE projects SET status='ACTIVE' WHERE id=$1", [project]);
    await db.query("UPDATE project_materials SET quantity_allocated=110 WHERE id=$1", [row.id]);
    expect(Number((await materials(project))[0]!.quantity_allocated)).toBe(110);
  });
  it("attaches to a related empty project only after explicit selection", async () => {
    const opp = await id("INSERT INTO opportunities DEFAULT VALUES RETURNING id");
    await db.query("UPDATE estimates SET opportunity_id=$1 WHERE id=$2", [opp, estimate]);
    const target = await id(
      "INSERT INTO projects(project_code,name,opportunity_id,contract_value) VALUES ('PR-EXISTING','Existing project',$1,999) RETURNING id",
      [opp],
    );
    await accept();
    await db.exec("SAVEPOINT choose_target");
    await expect(award()).rejects.toThrow(/already exists/);
    await db.exec("ROLLBACK TO SAVEPOINT choose_target");
    expect(await award(target)).toBe(target);
    const original = (
      await db.query<{ snapshot: { previous_project: { contract_value: number } } }>(
        "SELECT snapshot FROM project_original_budgets WHERE project_id=$1",
        [target],
      )
    ).rows[0]!;
    expect(original.snapshot.previous_project.contract_value).toBe(999);
  });
  it("does not silently overwrite a related project's existing material plan", async () => {
    const opp = await id("INSERT INTO opportunities DEFAULT VALUES RETURNING id");
    await db.query("UPDATE estimates SET opportunity_id=$1 WHERE id=$2", [opp, estimate]);
    await db.query("UPDATE projects SET opportunity_id=$1 WHERE id=$2", [opp, legacyProject]);
    await accept();
    await expect(award(legacyProject)).rejects.toThrow(/Reconcile/);
  });
  it("rejects legacy allocation writes instead of leaving two competing ledgers", async () => {
    await expect(
      db.query(
        "UPDATE project_inventory_allocations SET quantity_allocated=999 WHERE project_id=$1",
        [legacyProject],
      ),
    ).rejects.toThrow(/retired/);
  });
  it("prevents a client from forging an estimate-sourced material", async () => {
    await db.exec("SET ROLE authenticated");
    await expect(
      db.query(
        "INSERT INTO project_materials(project_id,name,unit_code,source_kind,source_line_id) VALUES ($1,'Forged','SQFT','ESTIMATE',$2)",
        [legacyProject, line],
      ),
    ).rejects.toThrow(/row-level security/);
  });
  it("allows field progress but denies writes from an accounting-only account", async () => {
    await accept();
    const project = await award();
    const row = (await materials(project))[0]!;
    await db.query("UPDATE user_roles SET role='field' WHERE user_id=$1", [actor]);
    await db.exec("SET ROLE authenticated");
    expect(
      (
        await db.query(
          "UPDATE project_materials SET quantity_allocated=110 WHERE id=$1 RETURNING id",
          [row.id],
        )
      ).rows,
    ).toHaveLength(1);
    await db.exec("RESET ROLE");
    await db.query("UPDATE user_roles SET role='accounting' WHERE user_id=$1", [actor]);
    await db.exec("SET ROLE authenticated");
    expect(
      (
        await db.query(
          "UPDATE project_materials SET quantity_allocated=99 WHERE id=$1 RETURNING id",
          [row.id],
        )
      ).rows,
    ).toHaveLength(0);
  });
  it("archives only unused additions and records material progress in project activity", async () => {
    await accept();
    const project = await award();
    await db.exec("SET ROLE authenticated");
    const added = await id(
      "INSERT INTO project_materials(project_id,name,unit_code,quantity_required,unit_cost) VALUES ($1,'Extra sand','TON',2,40) RETURNING id",
      [project],
    );
    await db.query("UPDATE project_materials SET is_archived=true WHERE id=$1", [added]);
    await db.query(
      "UPDATE project_materials SET is_archived=false,quantity_allocated=2,quantity_consumed=1 WHERE id=$1",
      [added],
    );
    const audit = (
      await db.query<{ title: string }>("SELECT title FROM activities WHERE related_id=$1", [
        project,
      ])
    ).rows;
    expect(audit.filter((a) => a.title.includes("Extra sand"))).toHaveLength(2);
    await expect(
      db.query("UPDATE project_materials SET is_archived=true WHERE id=$1", [added]),
    ).rejects.toThrow(/unused additional/);
  });
  it("keeps the frozen budget and copied rate after later catalog and progress changes", async () => {
    const material = await id(
      "INSERT INTO materials(name,default_unit_cost) VALUES ('Pavers',5) RETURNING id",
    );
    await db.query("UPDATE estimate_cost_lines SET material_id=$1 WHERE id=$2", [material, line]);
    await accept();
    const project = await award();
    const before = (
      await db.query("SELECT snapshot FROM project_original_budgets WHERE project_id=$1", [project])
    ).rows;
    await db.query("UPDATE materials SET default_unit_cost=99,is_active=false WHERE id=$1", [
      material,
    ]);
    await db.query(
      "UPDATE project_materials SET quantity_allocated=110,quantity_consumed=110 WHERE project_id=$1",
      [project],
    );
    expect(
      (
        await db.query("SELECT snapshot FROM project_original_budgets WHERE project_id=$1", [
          project,
        ])
      ).rows,
    ).toEqual(before);
    expect(Number((await materials(project))[0]!.unit_cost)).toBe(5);
  });
});

async function previewReconciliation(projectId = legacyProject) {
  return (
    await db.query<{ review: ReconciliationPreview }>(
      "SELECT preview_project_reconciliation($1,$2) AS review",
      [version, projectId],
    )
  ).rows[0]!.review;
}
async function connectExisting(
  preview: ReconciliationPreview,
  decisions: MaterialDecision[],
  notes = "Reviewed plan",
) {
  return id("SELECT reconcile_estimate_project($1,$2,$3,$4,$5) AS id", [
    version,
    preview.project.id,
    preview.review_token,
    JSON.stringify(decisions),
    notes,
  ]);
}
async function prepareExisting() {
  const opp = await id("INSERT INTO opportunities DEFAULT VALUES RETURNING id");
  await db.query("UPDATE estimates SET opportunity_id=$1 WHERE id=$2", [opp, estimate]);
  await db.query(
    "UPDATE projects SET opportunity_id=$1,contract_value=999,estimated_cost=555 WHERE id=$2",
    [opp, legacyProject],
  );
  await accept();
  const preview = await previewReconciliation();
  const decisions: MaterialDecision[] = preview.materials
    .filter((m) => !m.is_archived)
    .map((m) => ({
      material_id: m.id,
      action: m.unit_code === "SQFT" ? "MATCH" : "KEEP",
      estimate_line_id: m.unit_code === "SQFT" ? line : null,
    }));
  return { preview, decisions };
}

describe("existing project material reconciliation", () => {
  it("carries multiple source rows once, preserves their records, and keeps separate requirements", async () => {
    const extra = await id(
      "INSERT INTO project_materials(project_id,name,unit_code,quantity_required,quantity_allocated,quantity_consumed,unit_cost,notes) VALUES ($1,'Extra pavers','SQFT',20,10,2,8,'Original note') RETURNING id",
      [legacyProject],
    );
    const { preview, decisions } = await prepareExisting();
    await db.exec("SET ROLE authenticated");
    expect(await connectExisting(preview, decisions)).toBe(legacyProject);
    const rows = await materials(legacyProject);
    const current = rows.find((r) => r.source_line_id === line)!;
    expect(Number(current.quantity_required)).toBe(110);
    expect(Number(current.quantity_allocated)).toBe(160);
    expect(Number(current.quantity_consumed)).toBe(32);
    expect(Number(current.unit_cost)).toBe(5);
    const old = rows.find((r) => r.id === extra)!;
    expect(old).toMatchObject({ reconciled_to_id: current.id, notes: "Original note" });
    expect(Number(old.unit_cost)).toBe(8);
    for (const before of preview.materials) {
      const after = rows.find((r) => r.id === before.id)!;
      for (const field of [
        "quantity_required",
        "quantity_allocated",
        "quantity_consumed",
        "unit_cost",
      ] as const)
        expect(after[field] === null ? null : Number(after[field])).toBe(before[field]);
      expect(after.notes).toBe(before.notes);
    }
    const kept = rows.find((r) => r.unit_code === "BOX")!;
    expect(kept.reconciled_to_id).toBeNull();
    expect(Number(kept.quantity_required)).toBe(4);
    expect(rows.filter((r) => !r.reconciled_to_id)).toHaveLength(2);
    const connection = (
      await db.query<{ previous_materials: unknown; notes: string }>(
        "SELECT * FROM project_material_reconciliations WHERE project_id=$1",
        [legacyProject],
      )
    ).rows[0]!;
    expect(connection.previous_materials).toEqual(preview.materials);
    expect(connection.notes).toBe("Reviewed plan");
    const budget = (
      await db.query<{
        snapshot: {
          reconciliation: { previous_materials: unknown };
          previous_project: { contract_value: number };
        };
      }>("SELECT snapshot FROM project_original_budgets WHERE project_id=$1", [legacyProject])
    ).rows[0]!;
    expect(budget.snapshot.reconciliation.previous_materials).toEqual(preview.materials);
    expect(budget.snapshot.previous_project.contract_value).toBe(999);
    await db.exec("RESET ROLE");
    expect(
      (
        await db.query<{ value: number }>(
          "SELECT quantity_on_hand::float AS value FROM inventory_items WHERE id=$1",
          [stock],
        )
      ).rows[0]!.value,
    ).toBe(1000);
  });
  it("is idempotent for the same confirmed review and rejects a changed retry", async () => {
    const { preview, decisions } = await prepareExisting();
    expect(await connectExisting(preview, decisions)).toBe(legacyProject);
    expect(await connectExisting(preview, [...decisions].reverse(), "  Reviewed plan  ")).toBe(
      legacyProject,
    );
    expect((await db.query("SELECT * FROM project_material_reconciliations")).rows).toHaveLength(1);
    expect(
      (await materials(legacyProject)).filter((r) => r.source_kind === "ESTIMATE"),
    ).toHaveLength(1);
    await expect(connectExisting(preview, decisions, "Different notes")).rejects.toThrow(
      /already has a completed reconciliation/,
    );
  });
  it.each(["allocation", "new material", "project header", "archive"])(
    "rejects a review made stale by %s changes",
    async (change) => {
      const addition = await id(
        "INSERT INTO project_materials(project_id,name,unit_code) VALUES ($1,'Optional extra','TON') RETURNING id",
        [legacyProject],
      );
      const { preview, decisions } = await prepareExisting();
      if (change === "allocation")
        await db.query("UPDATE project_materials SET quantity_allocated=155 WHERE id=$1", [
          decisions.find((d) => d.action === "MATCH")!.material_id,
        ]);
      if (change === "new material")
        await db.query(
          "INSERT INTO project_materials(project_id,name,unit_code) VALUES ($1,'New sand','TON')",
          [legacyProject],
        );
      if (change === "project header")
        await db.query("UPDATE projects SET estimated_cost=777 WHERE id=$1", [legacyProject]);
      if (change === "archive")
        await db.query("UPDATE project_materials SET is_archived=true WHERE id=$1", [addition]);
      await db.exec("SAVEPOINT stale_review");
      await expect(connectExisting(preview, decisions)).rejects.toMatchObject({ code: "40001" });
      await db.exec("ROLLBACK TO SAVEPOINT stale_review");
      expect((await db.query("SELECT * FROM project_original_budgets")).rows).toHaveLength(0);
    },
  );
  it.each(["missing", "duplicate", "foreign"])(
    "requires every current project row exactly once: %s decision",
    async (issue) => {
      const { preview, decisions } = await prepareExisting();
      if (issue === "missing") decisions.pop();
      if (issue === "duplicate") decisions[1] = { ...decisions[0]! };
      if (issue === "foreign") decisions[0] = { ...decisions[0]!, material_id: actor };
      await expect(connectExisting(preview, decisions)).rejects.toThrow(
        /exactly one decision|Only current materials/,
      );
    },
  );
  it.each(["unit", "responsibility", "catalog"])(
    "rejects incompatible %s matches",
    async (kind) => {
      const catalog = await id(
        "INSERT INTO materials(name) VALUES ('Different product') RETURNING id",
      );
      const extra = await id(
        "INSERT INTO project_materials(project_id,name,unit_code,responsibility,material_id) VALUES ($1,'Wrong match',$2,$3,$4) RETURNING id",
        [
          legacyProject,
          kind === "unit" ? "TON" : "SQFT",
          kind === "responsibility" ? "CUSTOMER" : "DPG",
          kind === "catalog" ? catalog : null,
        ],
      );
      if (kind === "catalog") {
        const other = await id(
          "INSERT INTO materials(name) VALUES ('Estimate product') RETURNING id",
        );
        await db.query("UPDATE estimate_cost_lines SET material_id=$1 WHERE id=$2", [other, line]);
      }
      const { preview, decisions } = await prepareExisting();
      const decision = decisions.find((d) => d.material_id === extra)!;
      decision.action = "MATCH";
      decision.estimate_line_id = line;
      await expect(connectExisting(preview, decisions)).rejects.toThrow(/equivalent units/);
    },
  );
  it("agrees with the UI on equivalent aliases and carries alias quantities without conversion", async () => {
    for (const unit of [
      "sq ft",
      "SF",
      "SQ. FT.",
      "EACH",
      "ea",
      "LF",
      "LIN FT",
      "CY",
      "CU YD",
      "TON",
      "TONNE",
      "BOX",
    ])
      expect(
        (await db.query<{ unit: string }>("SELECT project_material_unit_key($1) AS unit", [unit]))
          .rows[0]!.unit,
      ).toBe(materialUnitKey(unit));
    await db.query("UPDATE estimate_cost_lines SET unit_code='SF' WHERE id=$1", [line]);
    const { preview, decisions } = await prepareExisting();
    await connectExisting(preview, decisions);
    expect(
      Number(
        (await materials(legacyProject)).find((m) => m.source_line_id === line)!.quantity_allocated,
      ),
    ).toBe(150);
  });
  it.each(["excluded", "other version"])("rejects a target from an %s scope", async (kind) => {
    const otherVersion =
      kind === "other version"
        ? await id(
            "INSERT INTO estimate_versions(estimate_id,version_number) VALUES ($1,2) RETURNING id",
            [estimate],
          )
        : version;
    const otherScope = await id(
      "INSERT INTO estimate_scopes(version_id,name,commercial_class) VALUES ($1,'Other',$2) RETURNING id",
      [otherVersion, kind === "excluded" ? "EXCLUDED" : "BASE"],
    );
    const otherLine = await id(
      "INSERT INTO estimate_cost_lines(scope_id,line_type,description,unit_code) VALUES ($1,'MATERIAL','Other','SQFT') RETURNING id",
      [otherScope],
    );
    const { preview, decisions } = await prepareExisting();
    decisions.find((d) => d.action === "MATCH")!.estimate_line_id = otherLine;
    expect(preview.lines.some((l) => l.id === otherLine)).toBe(false);
    await expect(connectExisting(preview, decisions)).rejects.toThrow(/Only included materials/);
  });
  it("allows an empty related project through the reviewed connection", async () => {
    const { preview } = await prepareExisting();
    const empty = await id(
      "INSERT INTO projects(project_code,name,opportunity_id) VALUES ('PR-EMPTY','Empty project',$1) RETURNING id",
      [preview.project.opportunity_id],
    );
    const emptyPreview = await previewReconciliation(empty);
    expect(await connectExisting(emptyPreview, [])).toBe(empty);
    expect(await materials(empty)).toHaveLength(1);
  });
  it.each(["preview", "original API"])(
    "rejects unrelated projects with missing relationship fields in the %s",
    async (api) => {
      await prepareExisting();
      const unrelated = await id(
        "INSERT INTO projects(project_code,name) VALUES ('PR-UNRELATED','Unrelated project') RETURNING id",
      );
      await expect(
        api === "preview" ? previewReconciliation(unrelated) : award(unrelated),
      ).rejects.toThrow(/same opportunity or property/);
    },
  );
  it.each(["field", "accounting"])("denies reconciliation to %s-only accounts", async (role) => {
    const { preview, decisions } = await prepareExisting();
    await db.query("UPDATE user_roles SET role=$1 WHERE user_id=$2", [role, actor]);
    await db.exec("SET ROLE authenticated; SAVEPOINT denied_preview");
    await expect(previewReconciliation()).rejects.toThrow(/permissions/);
    await db.exec("ROLLBACK TO SAVEPOINT denied_preview");
    await expect(connectExisting(preview, decisions)).rejects.toThrow(/permissions/);
  });
  it("rejects direct client reconciliation records and arbitrary source markers", async () => {
    const { preview, decisions } = await prepareExisting();
    await db.exec("SET ROLE authenticated; SAVEPOINT forged_record");
    await expect(
      db.query(
        "INSERT INTO project_material_reconciliations(project_id,budget_id,version_id,review_token,decisions,previous_materials) VALUES ($1,$2,$3,'token','[]','[]')",
        [legacyProject, actor, version],
      ),
    ).rejects.toThrow(/permission denied/);
    await db.exec("ROLLBACK TO SAVEPOINT forged_record");
    await expect(
      db.query("UPDATE project_materials SET reconciled_to_id=$1 WHERE id=$2", [
        preview.materials[0]!.id,
        decisions[1]!.material_id,
      ]),
    ).rejects.toThrow(/reviewed reconciliation/);
  });
  it("keeps earlier material records and the connection permanently locked", async () => {
    const { preview, decisions } = await prepareExisting();
    await connectExisting(preview, decisions);
    const earlier = decisions.find((d) => d.action === "MATCH")!.material_id;
    for (const sql of [
      "UPDATE project_materials SET reconciled_to_id=NULL WHERE id=$1",
      "UPDATE project_materials SET quantity_allocated=0,quantity_consumed=0 WHERE id=$1",
      "UPDATE project_materials SET notes='Rewritten' WHERE id=$1",
    ]) {
      await db.exec("SAVEPOINT locked_history");
      await expect(db.query(sql, [earlier])).rejects.toThrow(/earlier material record is locked/);
      await db.exec("ROLLBACK TO SAVEPOINT locked_history");
    }
    await expect(
      db.query(
        "UPDATE project_material_reconciliations SET notes='Rewritten' WHERE project_id=$1",
        [legacyProject],
      ),
    ).rejects.toThrow(/permanently locked/);
  });
  it.each(["COMPLETE", "CANCELLED"])(
    "rejects connection to a project closed as %s",
    async (status) => {
      const { preview, decisions } = await prepareExisting();
      await db.query("UPDATE projects SET status=$1 WHERE id=$2", [status, legacyProject]);
      await expect(connectExisting(preview, decisions)).rejects.toThrow(/open project/);
    },
  );
  it("rolls back copied progress, budget and header if the final source retirement fails", async () => {
    const { preview, decisions } = await prepareExisting();
    await db.exec(
      "CREATE FUNCTION fail_reconciliation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.reconciled_to_id IS NOT NULL THEN RAISE EXCEPTION 'Retirement failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_reconciliation BEFORE UPDATE ON project_materials FOR EACH ROW EXECUTE FUNCTION fail_reconciliation(); SAVEPOINT before_reconciliation;",
    );
    await expect(connectExisting(preview, decisions)).rejects.toThrow(/Retirement failure/);
    await db.exec("ROLLBACK TO SAVEPOINT before_reconciliation");
    expect((await db.query("SELECT * FROM project_original_budgets")).rows).toHaveLength(0);
    expect((await db.query("SELECT * FROM project_material_reconciliations")).rows).toHaveLength(0);
    expect(
      (await materials(legacyProject)).filter((r) => r.source_kind === "ESTIMATE"),
    ).toHaveLength(0);
    expect((await previewReconciliation()).project.contract_value).toBe(999);
    expect((await previewReconciliation()).materials).toEqual(preview.materials);
  });
});
