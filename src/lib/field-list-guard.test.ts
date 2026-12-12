import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
it("locks signed lines and checks project, stage and writer on direct database edits", async () => {
  const pg = new PGlite();
  try {
    const tables = readFileSync(
      new URL(
        "../../drizzle/migrations/0031_create_operations_expenses_payroll_blockers_reports.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await pg.exec(
      `create role authenticated;create role anon;create role service_role;
create schema auth;grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$select '10000000-0000-4000-8000-000000000001'::uuid$$;
create function public.can_write(text) returns boolean language sql stable as $$select $1='projects' and current_setting('fixture.writer')='yes'$$;
create table public.projects(id uuid primary key);
create table public.profiles(id uuid primary key);
create table public.estimate_versions(id uuid primary key);
insert into projects values(gen_random_uuid());
` +
        tables.slice(
          tables.indexOf("CREATE TABLE public.work_orders"),
          tables.indexOf(
            "WITH CHECK (auth.uid() IS NOT NULL);",
            tables.indexOf('CREATE POLICY "Team can manage material list items"'),
          ) + "WITH CHECK (auth.uid() IS NOT NULL);".length,
        ),
    );
    await pg.exec(
      readFileSync(new URL("../../docs/agent-os/field-list-guard.sql", import.meta.url), "utf8"),
    );
    await pg.exec(`insert into work_orders(work_order_number,title,project_id) select 'WO','Test',id from projects;
set role authenticated; set fixture.writer='no';`);
    const add =
      "insert into material_lists(title,project_id,work_order_id) select 'Test',project_id,id from work_orders";
    await expect(pg.exec(add)).rejects.toThrow(/access required/);
    await pg.exec("set fixture.writer='yes'");
    await expect(
      pg.exec("insert into material_lists(title,work_order_id) select 'Test',id from work_orders"),
    ).rejects.toThrow(/same project/);
    await pg.exec(add);
    await expect(
      pg.exec("update material_lists set stage='ready_for_walkthrough'"),
    ).rejects.toThrow(/Add materials/);
    await expect(pg.exec("update work_orders set project_id=null")).rejects.toThrow(/reassign/);
    const item =
      "insert into material_list_items(material_list_id,name) select id,'Stone' from material_lists";
    await pg.exec(item);
    await expect(pg.exec("update material_list_items set quantity=0")).rejects.toThrow(/quantity/);
    await expect(pg.exec("update material_lists set stage='sent_to_vendor'")).rejects.toThrow(
      /signature/,
    );
    await pg.exec("update material_lists set stage='ready_for_walkthrough'");
    await expect(pg.exec(item)).rejects.toThrow(/unsigned draft/);
    await pg.exec("update material_lists set stage='client_signed',client_signed_at=now()");
    for (const stmt of [
      item,
      "update material_list_items set quantity=10",
      "delete from material_list_items",
      "update material_lists set stage='draft',client_signed_at=null",
      "update material_lists set title='New'",
    ]) {
      await expect(pg.exec(stmt)).rejects.toThrow(/unsigned draft|locked/);
    }
    await pg.exec(
      "update material_lists set stage='assigned_to_coordinator';update material_lists set stage='sent_to_vendor'",
    );
    await expect(pg.exec("delete from material_lists")).rejects.toThrow(/permission denied/);
    expect((await pg.query("select name from material_list_items")).rows).toEqual([
      { name: "Stone" },
    ]);
  } finally {
    await pg.close();
  }
}, 30000);
