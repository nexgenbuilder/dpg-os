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
    readFileSync(new URL("../../docs/agent-os/crew-site-pins.sql", import.meta.url), "utf8"),
  );
  await user(actor);
});
afterEach(async () => {
  await pg.close();
});
it("accepts only current demo site revisions, hides stale locations and retains the audit", async () => {
  const save = (
    rev: number,
    lat: number | null,
    lon: number | null,
    id = actor,
    property = other,
  ) =>
    pg.query("select record_crew_site_pin($1,$2,'Orinda',$3,$4,$5) saved", [
      id,
      property,
      rev,
      lat,
      lon,
    ]);
  const sites = async () =>
    (await pg.query("select revision,latitude::float8 lat from crew_map_sites")).rows;
  expect(await sites()).toEqual([{ revision: 0, lat: null }]);
  await expect(save(0, 37, -122, other, actor)).rejects.toThrow(/open demo/);
  await expect(save(0, 0, 0)).rejects.toThrow();
  await expect(save(0, 37, null)).rejects.toThrow();
  await save(0, 37.88, -122.2);
  expect(await sites()).toEqual([{ revision: 1, lat: 37.88 }]);
  await expect(save(0, 37, -122)).rejects.toThrow(/Refresh/);
  await expect(pg.exec("delete from crew_site_pins")).rejects.toThrow(/permission/);
  await user(other);
  expect(await sites()).toEqual([]);
  await expect(save(1, null, null)).rejects.toThrow(/permissions/);
  await user(actor);
  await save(1, null, null);
  expect(await sites()).toEqual([{ revision: 2, lat: null }]);
  await save(2, 37.88, -122.2);
  await pg.exec("reset role; update projects set city='Changed'");
  await user(actor);
  expect(await sites()).toEqual([{ revision: 3, lat: null }]);
  expect((await pg.query("select * from crew_site_pins")).rows).toHaveLength(3);
});
