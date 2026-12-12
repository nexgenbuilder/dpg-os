import assert from "node:assert/strict";
import { buildPayPeriodReport } from "../../../src/lib/workforce-pay-period.ts";
import { summarizeWorkforcePeriod } from "../../../src/lib/agent-core/workforce-period-report.ts";

export async function workforceCases({ check, db, human, metadata, privateCall, project, owner }) {
  const field = "00000000-0000-4000-8000-000000000002";
  const [{ id: worker }] = await human(
    owner,
    (tx) =>
      tx`insert into public.workforce_employees(full_name,hourly_rate_cents) values('Synthetic schedule',4000) returning id`,
  );
  const [{ today, tomorrow }] =
    await db`select d::text today,(d+1)::text tomorrow from (select (now() at time zone 'America/Los_Angeles')::date d)x`;
  const rates = [{ employee_id: worker, hourly_rate_cents: 4000, burden_bps: 0 }];
  const schedule = (id, dates, review = rates) =>
    human(
      id,
      (tx) =>
        tx`select public.save_reviewed_workforce_schedule(${[worker]}::uuid[],${dates}::date[],null,480,${tx.json(review)},null) n`,
    );
  const read = (dates) =>
    privateCall("read_workforce_schedule_source", "$3::uuid[],$4::date[],null,480", [
      [worker],
      dates,
    ]);
  const hours = (id) =>
    privateCall("read_workforce_hours_source", "$3::uuid[],array[]::uuid[]", [[id]]);
  const save = (plan) =>
    human(owner, (tx) => tx`select public.save_reviewed_workforce_hours(${tx.json(plan)}) n`);
  const item = (before, actual) => ({
    before,
    reason: "Synthetic hours review",
    allocations: [{ project_id: null, scheduled_minutes: 480, actual_minutes: actual }],
  });
  await check("owner scheduling read returns roster and project without granting visit saves", async () => {
    const view = await privateCall("read_site_schedule", "$3::date[]", [[today,tomorrow]]);
    assert.ok(view.roster.some(row => row.id === worker));
    assert.ok(view.projects.some(row => row.id === project));
    assert.equal(view.date_basis,"America/Los_Angeles");
  });
  await check("metadata cannot save schedules or hours; field role denied by invoker", async () => {
    for (const proc of [
      "save_reviewed_workforce_hours(jsonb)",
      "save_reviewed_site_schedule(uuid[],date[],uuid,integer,jsonb,text,uuid,date,text,text,text,integer,integer)",
      "save_reviewed_workforce_schedule(uuid[],date[],uuid,integer,jsonb,text)",
    ]) {
      const [{ allowed }] = await metadata(
        (tx) =>
          tx`select has_function_privilege(current_user,${"public." + proc},'EXECUTE') allowed`,
      );
      assert.equal(allowed, false);
    }
    await assert.rejects(schedule(field, [today]), /finance permission/i);
  });
  await check("schedule preview, rate drift, concurrent duplicate and batch rollback", async () => {
    assert.equal((await read([today])).employees[0].hourly_rate_cents, 4000);
    await assert.rejects(
      schedule(owner, [today], [{ ...rates[0], hourly_rate_cents: 3900 }]),
      /rates changed/,
    );
    const result = await Promise.allSettled([schedule(owner, [today]), schedule(owner, [today])]);
    assert.equal(result.filter((x) => x.status === "fulfilled").length, 1);
    assert.match(result.find((x) => x.status === "rejected").reason.message, /Existing assignment/);
    await assert.rejects(schedule(owner, [today, tomorrow]), /Existing assignment/);
    assert.equal((await read([tomorrow])).existing_days.length, 0);
    await schedule(owner, [tomorrow]);
  });
  await check("future day rejects entire hours plan; zero absence and stale revision", async () => {
    const days = (await read([today, tomorrow])).existing_days;
    const current = (await hours(days.find((d) => d.work_date === today).id)).days[0];
    const future = (await hours(days.find((d) => d.work_date === tomorrow).id)).days[0];
    await assert.rejects(save([item(current, 0), item(future, 60)]), /through today/);
    assert.equal((await hours(current.id)).days[0].revision, current.revision);
    assert.equal((await save([item(current, 0)]))[0].n, 1);
    await assert.rejects(save([item(current, 60)]), /changed/);
    const source = await privateCall("read_workforce_period_source", "$3::date,$3::date", [today]);
    assert.ok(summarizeWorkforcePeriod(source, today, today).absentDays >= 1);
  });
  await check("split allocations match portal pay-period cents and minutes", async () => {
    const day = (await read([today])).existing_days[0];
    const before = (await hours(day.id)).days[0];
    const allocations = [
      { project_id: project, scheduled_minutes: 300, actual_minutes: 240 },
      { project_id: null, scheduled_minutes: 180, actual_minutes: 120 },
    ];
    await save([{ before, allocations, reason: "Synthetic split" }]);
    const source = await privateCall("read_workforce_period_source", "$3::date,$3::date", [today]);
    const portal = await human(
      owner,
      (tx) =>
        tx`select to_jsonb(d) row from public.workforce_current_days d where work_date=${today}`,
    );
    const report = summarizeWorkforcePeriod(source, today, today);
    assert.deepEqual(
      report.totals,
      buildPayPeriodReport(
        portal.map((r) => r.row),
        today,
        today,
        source.as_of_date,
      ).totals,
    );
    assert.equal(report.employees.find((e) => e.employeeId === worker).wageCents, 24000);
  });
  await check("cancelled and closed days reject reviewed hours", async () => {
    const [{ id }] = await human(
      owner,
      (tx) =>
        tx`insert into public.workforce_days(employee_id,work_date,scheduled_minutes) values(${worker},'2019-12-31',480) returning id`,
    );
    await human(
      owner,
      (tx) =>
        tx`insert into public.workforce_day_revisions(day_id,revision,allocations,reason) values(${id},1,'[]','Synthetic cancellation')`,
    );
    const cancelled = (await hours(id)).days[0];
    assert.deepEqual(cancelled.allocations, []);
    await assert.rejects(save([item(cancelled, 0)]), /noncancelled/);
    const [closed] =
      await db`select id from public.workforce_current_days where work_date='2020-01-01'`;
    await assert.rejects(save([item((await hours(closed.id)).days[0], 60)]), /closed/i);
  });
}
