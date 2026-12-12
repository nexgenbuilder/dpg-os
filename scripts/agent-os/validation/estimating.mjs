import assert from "node:assert/strict";
import { previewSavedProposal } from "../../../src/lib/agent-core/proposal-preview.ts";

export async function estimateCases({ check, db, audit, privateCall, human, owner }) {
  await db`insert into public.measurement_units(code,name,abbreviation) values ('HOUR','Synthetic hour','hr') on conflict (code) do nothing`;
  const [{ id: contact }] =
    await db`insert into public.contacts(first_name,last_name) values ('Synthetic','Customer') returning id`;
  const [{ id: property }] =
    await db`insert into public.properties(address) values ('Synthetic fixture address') returning id`;
  const [{ id: opp }] =
    await db`insert into public.opportunities(opportunity_code,name,contact_id,property_id) values('DEMO-O-VAL','Synthetic pricing',${contact},${property}) returning id`;
  const [{ id: crew }] =
    await db`insert into public.labor_classes(name,default_rate,default_unit_code) values('Synthetic pricing crew',50,'HOUR') returning id`;
  const [{ id: rate }] =
    await db`insert into public.labor_rates(labor_class_id,unit_code,rate,effective_date,is_current) values(${crew},'HOUR',50,current_date,true) returning id`;
  const bundleExec = await audit("create_estimate_bundle"),
    revisionExec = await audit("create_estimate_revision"),
    editExec = await audit("apply_estimate_revision_edits");
  const line = {
    basis: "ESTIMATED",
    line_type: "LABOR",
    responsibility: "DPG",
    description: "Private wage evidence",
    quantity: 1,
    unit_code: "HOUR",
    unit_cost: 50,
    crew_size: 1,
    duration: 1,
    waste_factor: 0,
    burden_factor: 0,
    factors: [],
  };
  const scope = {
    name: "Installation",
    quantity: 1,
    unit_code: "HOUR",
    execution_method: "SELF_PERFORM",
    commercial_class: "BASE",
    selection: "INCLUDED",
    factors: [],
    lines: [line],
  };
  const input = {
    request_id: "validation-bundle",
    name: "[DEMO] [DEMO] Synthetic",
    opportunity_id: opp,
    bundle: { selling_price: 100, scopes: [scope], project_factors: [] },
    rate_selections: [
      { scope_index: 0, line_index: 0, kind: "LABOR", rate_id: rate, entity_id: crew },
    ],
  };
  const totals = {
    selling_price: 100,
    projected_cost: 50,
    projected_profit: 50,
    margin_percent: 50,
    markup_percent: 100,
  };
  const bundle = (p) =>
    privateCall("create_estimate_bundle", "$3::uuid,$4::jsonb,$5::jsonb", [bundleExec, p, totals]);
  const preview = (id) => privateCall("read_proposal_preview_source", "$3::uuid", [id]);
  const revision = (p) =>
    privateCall("create_estimate_revision", "$3::uuid,$4::jsonb", [revisionExec, p]);
  let original, copy;
  await check("catalog discovery distinguishes exact and missing unit", async () => {
    const request = { kind: "LABOR", query: "Synthetic pricing crew", unit_code: "HOUR" };
    const r = await privateCall("find_estimate_rates", "$3::jsonb", [
      [request, { ...request, unit_code: "SQFT" }],
    ]);
    assert.equal(r.requests[0].candidates[0].rate_id, rate);
    assert.equal(r.requests[1].status, "not_found");
  });
  await check("material expiration and subcontractor effective dates", async () => {
    const [{ id: vendor }] =
      await db`insert into public.vendors(name) values ('Synthetic vendor') returning id`;
    const [{ id: material }] =
      await db`insert into public.materials(name) values ('Synthetic pavers') returning id`;
    const [{ id: quote }] =
      await db`insert into public.vendor_material_rates(vendor_id,material_id,unit_code,cost_per_unit,effective_date)
      values(${vendor},${material},'SQFT',12,current_date-5) returning id`;
    const [{ id: sub }] =
      await db`insert into public.subcontractors(name) values ('Synthetic sub') returning id`;
    const [{ id: subRate }] =
      await db`insert into public.subcontractor_rates(subcontractor_id,trade,unit_code,rate)
      values(${sub},'Synthetic masonry','SQFT',25) returning id`;
    const lookup = () =>
      privateCall("find_estimate_rates", "$3::jsonb", [
        [
          { kind: "MATERIAL", query: "Synthetic pavers", unit_code: "SQFT" },
          { kind: "SUBCONTRACT", query: "Synthetic masonry", unit_code: "SQFT" },
        ],
      ]);
    const current = await lookup();
    assert.deepEqual(
      current.requests.map((r) => r.candidates[0].rate_id),
      [quote, subRate],
    );
    await db`update public.vendor_material_rates set expiration_date=current_date-1 where id=${quote}`;
    await db`update public.subcontractor_rates set effective_date=current_date+1 where id=${subRate}`;
    assert.deepEqual(
      (await lookup()).requests.map((r) => r.status),
      ["not_found", "not_found"],
    );
  });
  await check("missing cost and stale catalog rate roll back parent estimate", async () => {
    const bad = structuredClone(input);
    bad.bundle.scopes[0].lines[0].unit_cost = 0;
    await assert.rejects(bundle(bad), /unresolved/);
    bad.bundle.scopes[0].lines[0].unit_cost = 44;
    await assert.rejects(bundle(bad), /rate unavailable or changed/i);
    assert.equal((await db`select id from public.estimates where opportunity_id=${opp}`).length, 0);
  });
  await check("estimate bundle saves immutable catalog evidence and replays receipt", async () => {
    const saved=await bundle(input); original=saved.version_id;
    assert.equal(saved.name,"[DEMO] Synthetic");assert.match(saved.estimate_code,/^DEMO-AI-EST-/);assert.equal(saved.existing_draft_estimate_count,0);assert.equal(saved.quantity_verified,false);
    assert.equal((await bundle(input)).replayed, true);
    const [{ rate_snapshot: snapshot }] =
      await db`select rate_snapshot from public.estimate_cost_lines l join public.estimate_scopes s on l.scope_id=s.id where s.version_id=${original}`;
    assert.equal(snapshot.labor_rate_id, rate);
    assert.equal(snapshot.rate_verified,true);assert.equal(snapshot.quantity_verified,false);assert.equal(snapshot.submitted_basis,"ESTIMATED");
    const extra=await bundle({...input,request_id:"validation-bundle-second"});
    assert.equal(extra.existing_draft_estimate_count,1);assert.equal(extra.warnings.length,1);
  });
  await check("proposal projection excludes internal wage evidence", async () => {
    await db`update public.estimate_scopes set customer_description='Install fixture' where version_id=${original}`;
    const r = previewSavedProposal(await preview(original));
    assert.equal(r.status, "draft_preview", JSON.stringify(r.review.blockers));
    assert.equal(r.final_pdf_created, false);
    assert.doesNotMatch(
      JSON.stringify(r.proposal),
      /Private wage evidence|labor_rate_id|projected_profit|unit_cost/,
    );
  });
  await check("pricing question change invalidates reviewed source fingerprint", async () => {
    const before = await preview(original);
    await db`insert into public.estimate_open_questions(version_id,question,blocks_pricing) values(${original},'Unconfirmed synthetic scope?',true)`;
    const source = await preview(original);
    assert.equal(source.blocking_questions, 1);
    assert.notEqual(source.source_fingerprint, before.source_fingerprint);
  });
  await check("stale source denied and current revision receipt replays", async () => {
    const source = await preview(original);
    const p = {
      request_id: "validation-revision",
      revision_reason: "Fixture review",
      source_version_id: original,
      source_fingerprint: source.source_fingerprint,
    };
    await assert.rejects(revision({ ...p, source_fingerprint: "0".repeat(32) }), /changed/);
    copy = (await revision(p)).version_id;
    assert.equal((await revision(p)).replayed, true);
  });
  await check("blocking pricing question survives revision and blocks proposal", async () => {
    const next = await preview(copy);
    assert.equal(next.blocking_questions, 1);
    assert.equal(previewSavedProposal(next).status, "blocked");
  });
  await check("revision edit rechecks fingerprint, applies once and replays receipt", async () => {
    const p = {
      request_id: "validation-reprice",
      source_version_id: copy,
      revision_reason: "Fixture reprice",
      changes: [],
      catalog_replacements: [],
      price_mode: "SET_PRICE",
      price_value: 125,
    };
    const prepared = await privateCall("prepare_estimate_revision_edit", "$3::uuid,$4::jsonb", [
      editExec,
      p,
    ]);
    p.source_fingerprint = prepared.snapshot.source_fingerprint;
    const save = (params) =>
      privateCall("apply_estimate_revision_edits", "$3::uuid,$4::jsonb,$5::jsonb", [
        editExec,
        params,
        {
          ...totals,
          selling_price: 125,
          projected_profit: 75,
          margin_percent: 60,
          markup_percent: 150,
        },
      ]);
    await assert.rejects(save({ ...p, source_fingerprint: "0".repeat(32) }), /changed/);
    await save(p);
    assert.equal((await save(p)).replayed, true);
    assert.equal(Number((await preview(copy)).version.selling_price), 125);
  });

  const questions = (tx, version) => tx`
    select q.question, q.status, q.scope_id, q.created_by, s.version_id as scope_version
    from public.estimate_open_questions q left join public.estimate_scopes s on s.id=q.scope_id
    where q.version_id=${version} order by q.question`;
  await check(
    "human question edit invalidates an actual previously reviewed revision",
    async () => {
      const source = await preview(copy);
      const [{ id: scope }] =
        await db`select id from public.estimate_scopes where version_id=${copy} limit 1`;
      await human(
        owner,
        (
          tx,
        ) => tx`insert into public.estimate_open_questions(version_id,scope_id,question,blocks_pricing,status)
      values (${copy},${scope},'Scoped fixture question',true,'OPEN'),
      (${copy},${scope},'Resolved fixture question',false,'ANSWERED'),
      (${copy},null,'Dismissed fixture question',false,'DISMISSED')`,
      );
      await assert.rejects(
        revision({
          request_id: "review-before-question",
          source_version_id: copy,
          revision_reason: "Synthetic stale approval",
          source_fingerprint: source.source_fingerprint,
        }),
        /changed/i,
      );
    },
  );
  await check("portal question editor rejects a scope from another version", async () => {
    const [{ id: foreignScope }] =
      await db`select id from public.estimate_scopes where version_id=${original} limit 1`;
    await assert.rejects(
      human(
        owner,
        (tx) => tx`insert into public.estimate_open_questions(version_id,scope_id,question)
      values(${copy},${foreignScope},'Synthetic foreign scope')`,
      ),
      /scope must belong/i,
    );
  });
  await check(
    "overlapping portal question edit serializes against the agent revision",
    async () => {
      const source = await preview(copy);
      const params = {
        request_id: "validation-concurrent-review",
        source_version_id: copy,
        source_fingerprint: source.source_fingerprint,
        revision_reason: "Synthetic concurrent edit",
      };
      let result;
      await human(owner, async (tx) => {
        const [{ pid }] = await tx`select pg_backend_pid() pid`;
        await tx`update public.estimate_open_questions set question='Scoped fixture question (updated)'
        where version_id=${copy} and question='Scoped fixture question'`;
        result = Promise.allSettled([revision(params)]);
        for (let attempt = 0; attempt < 150; attempt++) {
          const [{ waiting }] =
            await db`select exists(select 1 from pg_stat_activity where ${pid}::int=any(pg_blocking_pids(pid))) waiting`;
          if (waiting) return;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw Error("Concurrent revision did not wait for the portal edit");
      });
      const [outcome] = await result;
      assert.equal(outcome.status, "rejected");
      assert.match(outcome.reason.message, /changed/i);
    },
  );
  await check(
    "agent revision remaps open scope questions and retains resolved source history",
    async () => {
      const source = await preview(copy);
      const before = await questions(db, copy);
      const result = await revision({
        request_id: "validation-scoped-question",
        source_version_id: copy,
        revision_reason: "Synthetic scope remapping",
        source_fingerprint: source.source_fingerprint,
      });
      const rows = await questions(db, result.version_id);
      assert.deepEqual(
        rows.map((r) => r.question),
        before.filter((r) => r.status === "OPEN").map((r) => r.question),
      );
      const scoped = rows.find((r) => r.question === "Scoped fixture question (updated)");
      assert.equal(scoped.scope_version, result.version_id);
      assert.equal(scoped.created_by, owner);
      assert.deepEqual(await questions(db, copy), before);
    },
  );
  await check("human portal revision retains blocking questions", async () => {
    const [{ id: clone }] = await human(
      owner,
      (tx) => tx`select public.clone_estimate_revision(${copy},'Synthetic portal clone') id`,
    );
    const before = await questions(db, copy);
    assert.ok(before.some((q) => q.status === "OPEN"));
    const after = await questions(db, clone);
    assert.deepEqual(
      after.map((q) => q.question),
      before.filter((q) => q.status === "OPEN").map((q) => q.question),
    );
  });
  await check("portal approval is refused while pricing blockers are open", async () => {
    const [{ n }] =
      await db`select count(*)::int n from public.estimate_open_questions where version_id=${copy} and status='OPEN' and blocks_pricing`;
    assert.ok(n > 0);
    // Roll back even if the business rule is missing so later tests cannot consume an approved fixture.
    const rollback = Error("rollback fixture");
    let approved = false;
    try {
      await human(owner, async (tx) => {
        await tx`update public.estimate_versions set status='IN_REVIEW' where id=${copy}`;
        const changed =
          await tx`update public.estimate_versions set status='APPROVED',approved_by=${owner},approved_at=now(),locked_at=now()
          where id=${copy} returning status`;
        approved = changed[0]?.status === "APPROVED";
        throw rollback;
      });
    } catch (e) {
      if (e !== rollback && !/question|pricing blocker/i.test(e.message)) throw e;
    }
    assert.equal(approved, false, "Database accepted approval with unresolved pricing questions");
  });
}
