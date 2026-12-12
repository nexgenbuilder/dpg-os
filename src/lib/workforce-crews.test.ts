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
 create table public.projects(id uuid primary key);
 create table public.expenses(id uuid primary key,vendor text,category text,amount numeric,expense_date date,project_id uuid references public.projects(id));
 create function public.can_write(text) returns boolean language sql stable as $$select $1='finance' and auth.uid()='${actor}'::uuid$$;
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
  await user(actor);
}, 30000);
afterEach(async () => {
  await pg?.close();
});
it("shares crews only with authorized staff and preserves existing assignments on archive", async () => {
  const {
    rows: [a, b],
  } = await pg.query<{ id: string }>(
    "insert into workforce_employees(full_name,hourly_rate_cents) values ('Demo lead',2500),('Demo helper',2200) returning id",
  );
  const save = (ids: string[], lead: string, name = "Site A") =>
    pg.query<{ id: string }>("select save_workforce_crew($1,$2,$3) id", [name, ids, lead]);
  const ids = [a!.id, b!.id];
  await expect(save([a!.id, a!.id], a!.id)).rejects.toThrow(/distinct/);
  await expect(save([a!.id], b!.id)).rejects.toThrow(/foreman/);
  const crew = (await save(ids, a!.id)).rows[0]!.id;
  await expect(save(ids, a!.id, " site a ")).rejects.toThrow(/unique/);
  await pg.query("select schedule_workforce_week($1,array[current_date+2],null,480)", [ids]);
  await expect(
    pg.query("select schedule_workforce_week($1,array[current_date+2,current_date+3],null,480)", [
      ids,
    ]),
  ).rejects.toThrow();
  await expect(pg.exec("update workforce_crews set name='changed'")).rejects.toThrow(/permission/);
  await user(other);
  expect((await pg.query("select * from workforce_crews")).rows).toHaveLength(0);
  await expect(save(ids, b!.id, "Other")).rejects.toThrow(/permission/);
  const archive = () => pg.query("select archive_workforce_crew($1) ok", [crew]);
  await expect(archive()).rejects.toThrow(/permission/);
  await user(actor);
  expect((await archive()).rows).toEqual([{ ok: true }]);
  expect((await archive()).rows).toEqual([{ ok: false }]);
  expect((await pg.query("select created_by,archived_by from workforce_crews")).rows).toEqual([
    { created_by: actor, archived_by: actor },
  ]);
  expect((await pg.query("select * from workforce_days")).rows).toHaveLength(2);
  await pg.query("update workforce_employees set is_active=false where id=$1", [b!.id]);
  await expect(save(ids, a!.id)).rejects.toThrow(/active roster/);
});
