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
 create table public.projects(id uuid primary key,name text,city text,project_code text,status text,target_completion date);
 create table public.expenses(id uuid primary key,vendor text,category text,amount numeric,expense_date date,project_id uuid references public.projects(id));
 create function public.can_write(text) returns boolean language sql stable as $$select $1 in ('finance','projects') and auth.uid()='${actor}'::uuid$$;
 grant usage on schema auth to authenticated;
 grant select on public.profiles,public.projects to authenticated;
 grant select,insert,update,delete on public.expenses to authenticated;
 insert into public.profiles values('${actor}',true),('${other}',true);`);
  for (const f of [
    "0052_workforce_timekeeping",
    "0053_workforce_week",
    "0054_workforce_revisions",
    "0055_workforce_period_close",
  ])
    await pg.exec(
      readFileSync(new URL("../../drizzle/migrations/" + f + ".sql", import.meta.url), "utf8"),
    );
  await pg.exec(
    readFileSync(new URL("../../docs/agent-os/workforce-crews.sql", import.meta.url), "utf8"),
  );
  await pg.exec(
    `create role dpg_agent_metadata; create schema dpg_agent_private;grant usage on schema dpg_agent_private to dpg_agent_metadata; create function dpg_agent_private.rehearsal_actor(uuid,text,text[]) returns uuid language sql as $$ select case when $2='valid' and $3=array['workforce.read','finance.read','projects.read'] then $1 end $$; create table project_milestones(id uuid,project_id uuid,name text,due_date date,completed_at timestamptz); grant select on project_milestones to authenticated; insert into projects values('${actor}','Demo','Alamo','DEMO-P-1','ACTIVE',current_date+2);`,
  );
  for (const f of ["workforce-reviewed-schedule", "site-agenda", "site-schedule-agent"])
    await pg.exec(
      readFileSync(new URL("../../docs/agent-os/" + f + ".sql", import.meta.url), "utf8"),
    );
  await user(actor);
}, 30000);
afterEach(async () => {
  await pg?.close();
});
it("checks operator access, exposes availability and rolls back shifts when a visit conflicts", async () => {
  const worker = (
    await pg.query<{ id: string }>(
      "insert into workforce_employees(full_name,hourly_rate_cents) values('Demo lead',2500) returning id",
    )
  ).rows[0]!.id;
  await pg.query("select save_workforce_crew('Demo crew',array[$1::uuid],$1)", [worker]);
  const read = async (digest: string) =>
    (
      await pg.query<{
        p: {
          roster: { available_dates: string[] }[];
          crews: unknown[];
          visits: unknown[];
          occupied: unknown[];
        };
      }>("select dpg_agent_private.read_site_schedule($1,$2,array[current_date+2]) p", [
        actor,
        digest,
      ])
    ).rows[0]!.p;
  const save = (visit: string, partner: string) =>
    pg.query(
      "select save_reviewed_site_schedule(array[$5::uuid],array[current_date+2],$1,480,$2,'Demo',$3,current_date+2,'delivery',$4,'Stone',480,540)",
      [
        actor,
        JSON.stringify([{ employee_id: worker, hourly_rate_cents: 2500, burden_bps: 0 }]),
        visit,
        partner,
        worker,
      ],
    );
  await pg.exec("reset role;set role dpg_agent_metadata");
  expect(await read("bad")).toBeNull();
  const snapshot = await read("valid");
  expect(snapshot.crews).toHaveLength(1);
  expect(snapshot.roster[0]!.available_dates).toHaveLength(1);
  await expect(save(other, "Supplier")).rejects.toThrow(/permission/);
  await user(actor);
  await pg.query(
    "select record_site_visit($1,0,$1,'delivery','Supplier','Stone',current_date+2,480,540,'planned')",
    [actor],
  );
  await expect(save(other, "Supplier")).rejects.toThrow(/Overlapping/);
  expect((await pg.query("select * from workforce_days")).rows).toHaveLength(0);
  await save(other, "Second supplier");
  await expect(save(other, "Second supplier")).rejects.toThrow();
  await pg.exec("reset role;set role dpg_agent_metadata");
  const result = await read("valid");
  expect(result.visits).toHaveLength(2);
  expect(result.occupied).toHaveLength(1);
  expect(result.roster[0]!.available_dates).toEqual([]);
});
