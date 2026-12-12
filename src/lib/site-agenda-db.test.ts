import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeEach, afterEach, it, expect } from "vitest";
const actor = "00000000-0000-4000-8000-000000000001",
  other = "00000000-0000-4000-8000-000000000002";
let pg: PGlite;
async function user(id: string) {
  await pg.exec("reset role; set role authenticated");
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
beforeEach(async () => {
  pg = new PGlite();
  await pg.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key,is_active boolean not null);
 create table public.projects(id uuid primary key,property_id uuid,city text,status text,project_code text);
 create function public.can_write(text) returns boolean language sql stable as $$select $1 in ('projects','finance') and auth.uid()='${actor}'::uuid$$;
 grant usage on schema auth to authenticated;
 grant select on public.profiles,public.projects to authenticated;
 insert into public.profiles values('${actor}',true),('${other}',true);
 insert into public.projects values('${actor}','${other}','Orinda','ACTIVE','DEMO-P-001'),('${other}','${actor}','Other','ACTIVE','NONDEMO');`);
  await pg.exec(
    `alter table projects add column target_completion date default current_date;create table project_milestones(id uuid primary key, project_id uuid,name text,due_date date,completed_at timestamptz);grant select on project_milestones to authenticated;insert into project_milestones values(gen_random_uuid(),'${actor}','Walkthrough',current_date,null),(gen_random_uuid(),'${actor}','Done',current_date,now());`,
  );
  await pg.exec(
    readFileSync(new URL("../../docs/agent-os/site-agenda.sql", import.meta.url), "utf8"),
  );
  await user(actor);
});
afterEach(async () => {
  await pg.close();
});
it("merges live milestones and targets with audited visits, rejects conflicts and stale edits", async () => {
  const record = (
    id = actor,
    revision = 0,
    state = "planned",
    start = 480,
    project = actor,
    kind = "subcontractor",
    partner = "Demo Crew",
  ) =>
    pg.query("select record_site_visit($1,$2,$3,$4,$5,'Paving',current_date,$6,$7,$8)", [
      id,
      revision,
      project,
      kind,
      partner,
      start,
      start + 60,
      state,
    ]);
  const read = async () =>
    (await pg.query("select kind,state from site_agenda order by kind")).rows;
  expect(await read()).toEqual([
    { kind: "milestone", state: "open" },
    { kind: "target", state: "open" },
  ]);
  await expect(record(actor, 0, "planned", 480, other)).rejects.toThrow(/Open demo/);
  await expect(record(actor, 0, "confirmed")).rejects.toThrow(/Refresh/);
  await record();
  await expect(record()).rejects.toThrow(/Refresh/);
  await expect(
    record(other, 0, "planned", 500, actor, "subcontractor", "demo  crew"),
  ).rejects.toThrow(/Overlapping/);
  await record(other, 0, "planned", 540);
  await record(actor, 1, "confirmed");
  await expect(record(actor, 2, "confirmed", 600)).rejects.toThrow(/Refresh/);
  await record(actor, 2, "planned", 600);
  await record(actor, 3, "canceled", 600);
  await expect(record(actor, 4, "planned", 600)).rejects.toThrow(/Refresh/);
  await record("00000000-0000-4000-8000-000000000003", 0, "planned", 480, actor, "delivery");
  await expect(
    record("00000000-0000-4000-8000-000000000004", 0, "planned", 480, actor, "delivery"),
  ).rejects.toThrow(/Overlapping/);
  expect(await read()).toHaveLength(4);
  expect(
    (await pg.query("select * from site_visit_history where actor=$1", [actor])).rows,
  ).toHaveLength(6);
  await expect(pg.exec("delete from site_visit_history")).rejects.toThrow(/permission/);
  await user(other);
  expect(await read()).toEqual([]);
  await expect(record()).rejects.toThrow(/permissions/);
});
