import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createAgentCredential } from "../../../src/lib/agent-core/credentials.server.ts";
import { createOwnerPreviewScopeExpander } from "../../../src/lib/agent-core/owner-preview.server.ts";
import { rehearsalOperations } from "../../../src/lib/agent-core/rehearsal-operations.server.ts";
import postgres from "postgres";
import { estimateCases } from "./estimating.mjs";
import { workforceCases } from "./workforce.mjs";
import { financeCases } from "./finance.mjs";

const host = process.env.FIXTURE_DIR;
if (
  !host ||
  !realpathSync(host).startsWith("/tmp/") ||
  !readFileSync(host + "/data/postmaster.pid", "utf8").includes(host + "/data")
)
  throw Error("Use native.sh");
const db = postgres({
  host,
  port: 35439,
  username: "postgres",
  database: "postgres",
  onnotice: () => {},
});
const { credentialId: key, digest, token } = createAgentCredential();
const connection = randomUUID();
const scopes = [
  "work.read",
  "work.write",
  "workforce.read",
  "finance.read",
  "projects.read",
  "materials.read",
  "estimating.read",
  "estimating.draft",
  "crm.read",
];
let passed = 0,
  failed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log("PASS", name);
    passed++;
  } catch (e) {
    console.error("FAIL", name, e.code ?? "", e.message);
    failed++;
  }
}
try {
  for (const name of [
    "independent-owner-preview-streamlined",
    "owner-scope-expansion-column-grant",
    "rehearsal-operations",
    "compound-workflows",
    "task-batch-workflow",
    "find-estimate-rates",
    "estimate-bundle-workflow",
    "estimate-revision-workflow",
    "estimate-revision-edits",
    "proposal-preview",
    "workforce-period-source",
    "workforce-schedule-preview",
    "workforce-reviewed-schedule",
    "workforce-hours-review",
    "project-labor-source",
    "receipt-allocation-report",
    "receipt-command-source",
    "expense-search",
  ]) {
    await db.begin((tx) => tx.unsafe(readFileSync("docs/agent-os/" + name + ".sql", "utf8")));
    console.log("APPLIED", name);
  }
  const [{ employee_id: owner }] = await db`select employee_id from dpg_agent_private.pilot_owner`;
  await db`insert into dpg_agent_private.connections(id,employee_id,provider,label,scopes,status,expires_at) values(${connection},${owner},'other','Synthetic validation',${scopes},'active',now()+interval '1 day')`;
  await db`insert into dpg_agent_private.credentials(id,connection_id,digest,expires_at) values(${key},${connection},${digest},now()+interval '1 day')`;
  await db`insert into dpg_agent_private.owner_preview_grants(connection_id,employee_id,connection_revision) values(${connection},${owner},1)`;
  const human = (id, fn) =>
    db.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: id, aal: "aal2" })},true)`;
      return fn(tx);
    });
  const metadata = (fn) =>
    db.begin(async (tx) => {
      await tx`set local role dpg_agent_metadata`;
      return fn(tx);
    });
  await check("metadata role expands owner scope, keeps original key and rebinds revision", async()=>{
    const newConnection=randomUUID(),issued=createAgentCredential();
    const oldScopes=["crm.read"],newScopes=["crm.read","finance.read","projects.read","workforce.read"];
    await db`insert into dpg_agent_private.connections(id,employee_id,provider,label,scopes,status,expires_at) values(${newConnection},${owner},'other','Synthetic scope expansion',${oldScopes},'active',now()+interval '1 day')`;
    await db`insert into dpg_agent_private.credentials(id,connection_id,digest,expires_at) values(${issued.credentialId},${newConnection},${issued.digest},now()+interval '1 day')`;
    await db`insert into dpg_agent_private.owner_preview_grants(connection_id,employee_id,connection_revision) values(${newConnection},${owner},1)`;
    const adapter=tx=>({query:(statement,parameters=[])=>tx.unsafe(statement,parameters)});
    const expand=createOwnerPreviewScopeExpander({transaction:run=>metadata(tx=>run(adapter(tx)))});
    const before=await db`select expires_at,revoked_at from dpg_agent_private.credentials where id=${issued.credentialId}`;
    assert.equal(await expand(newConnection,owner,1,newScopes),true);
    const [current]=await db`select c.scopes,c.revision,g.connection_revision from dpg_agent_private.connections c join dpg_agent_private.owner_preview_grants g on g.connection_id=c.id where c.id=${newConnection}`;
    assert.deepEqual(current.scopes,[...newScopes].sort());
    assert.equal(current.revision,2);assert.equal(current.connection_revision,2);
    assert.deepEqual(await db`select expires_at,revoked_at from dpg_agent_private.credentials where id=${issued.credentialId}`,before);
    const [allowed]=await metadata(tx=>tx`select dpg_agent_private.read_workforce_period_source(${issued.credentialId},${issued.digest},current_date,current_date) as payload`);
    assert.ok(allowed.payload);
    assert.equal(await expand(newConnection,owner,1,newScopes),false);
    assert.equal(await expand(newConnection,owner,2,oldScopes),false);
    assert.equal(await expand(newConnection,randomUUID(),2,newScopes),false);
    await assert.rejects(metadata(tx=>tx`update dpg_agent_private.connections set employee_id=employee_id where id=${newConnection}`),e=>e.code==="42501");
  });
  const privateCall = (name, signature, args) =>
    metadata(
      async (tx) =>
        (
          await tx.unsafe(
            "select dpg_agent_private." + name + "($1::uuid,$2," + signature + ") value",
            [key, digest, ...args],
          )
        )[0].value,
    );
  const audit = async (name) => {
    const id = randomUUID();
    await db`insert into dpg_agent_private.execution_events(execution_id,connection_id,employee_id,operation,phase) values(${id},${connection},${owner},${name},'started')`;
    return id;
  };
  const [{ id: project }] =
    await db`insert into public.projects(project_code,name) values('DEMO-P-VALIDATION','Synthetic validation') returning id`;
  const period = () => privateCall("read_workforce_period_source", "current_date,current_date", []);
  await check("real designated owner grant and digest", async () =>
    assert.ok((await period()).days),
  );
  await check("wrong credential digest and direct metadata writes denied", async () => {
    const [row] = await metadata(
      (tx) =>
        tx`select dpg_agent_private.read_workforce_period_source(${key},${"0".repeat(64)},current_date,current_date) source`,
    );
    assert.equal(row.source, null);
    await assert.rejects(
      metadata(
        (tx) =>
          tx`insert into public.workforce_employees(full_name,hourly_rate_cents) values('Synthetic denied',0)`,
      ),
      (e) => e.code === "42501",
    );
  });
  await check("missing scope, wrong owner role and revoked key deny data", async () => {
    for (const [change, undo] of [
      [
        () =>
          db`update dpg_agent_private.connections set scopes=array['work.read'] where id=${connection}`,
        () => db`update dpg_agent_private.connections set scopes=${scopes} where id=${connection}`,
      ],
      [
        () => db`delete from public.user_roles where user_id=${owner} and role='owner_admin'`,
        () => db`insert into public.user_roles(user_id,role) values(${owner},'owner_admin')`,
      ],
      [
        () => db`update dpg_agent_private.credentials set revoked_at=now() where id=${key}`,
        () => db`update dpg_agent_private.credentials set revoked_at=null where id=${key}`,
      ],
    ]) {
      await change();
      try {
        assert.equal(await period(), null);
      } finally {
        await undo();
      }
    }
  });
  await check("task batch rollback and exactly-once receipt", async () => {
    const call = await audit("create_task_batch");
    const task = {
      title: "Synthetic",
      description: "Validation",
      priority: "HIGH",
      due_at: new Date(Date.now() + 86400000).toISOString().replace(/\.\d{3}Z$/, "Z"),
    };
    const input = {
      request_id: "validation-task",
      related_id: project,
      related_type: "project",
      tasks: [task, task],
    };
    const save = (plan) =>
      privateCall("create_rehearsal_task_batch", "$3::uuid,$4::jsonb", [call, plan]);
    await assert.rejects(
      save({ ...input, tasks: [task, { ...task, priority: "BAD" }] }),
      /priority/i,
    );
    assert.equal((await db`select id from public.tasks where related_id=${project}`).length, 0);
    const result = await save(input);
    assert.equal(result.created_count, 2);
    assert.equal((await save(input)).replayed, true);
    await assert.rejects(save({ ...input, tasks: [task] }), /different input/);
    assert.equal((await db`select id from public.tasks where related_id=${project}`).length, 2);
  });
  await check("registry rate discovery across unprepared postgres.js transport", async () => {
    const transport = postgres({
      host,
      port: 35439,
      username: "fixture_metadata",
      database: "postgres",
      prepare: false,
    });
    try {
      for (const value of [[{kind:"LABOR"}],{request_id:"synthetic",nested:{a:[1,2]},note:"quote \" and backslash \\"}]) {
        const [row]=await transport.unsafe("select $1::text::jsonb as payload",[JSON.stringify(value)]);
        assert.deepEqual(row.payload,value);
      }
      const ops = rehearsalOperations(
        {
          query: (statement, parameters) =>
            transport.unsafe(
              statement,
              parameters.map((p) => (Array.isArray(p) ? transport.array(p) : p)),
            ),
        },
        token,
      );
      const result = await ops.find_estimate_rates.invoke(
        { requests: [{ kind: "LABOR", query: "Synthetic missing", unit_code: "HOUR" }] },
        { toolCallId: "fixture" },
      );
      assert.equal(result.requests[0].status, "not_found");
    } finally {
      await transport.end();
    }
  });
  await estimateCases({ check, db, audit, privateCall });
  await workforceCases({ check, db, human, metadata, privateCall, project, owner });
  await financeCases({check,db,privateCall,project});
  await check("receipt oversight matches human metadata and rejects invalid key or missing scope",async()=>{
    const args=["2020-01-01","2020-01-07"],read=()=>privateCall("read_receipt_command_source","$3::date,$4::date",args);
    const actual=await read();
    const [expected]=await human(owner,tx=>tx`select public.read_company_receipt_command(${args[0]}::date,${args[1]}::date) as payload`);
    assert.deepEqual(actual.drafts,expected.payload.drafts);
    assert.deepEqual(actual.activity,expected.payload.activity);
    assert.equal(actual.missingReceiptReferences,expected.payload.missingReceiptReferences);
    assert.doesNotMatch(JSON.stringify(actual),/source_sha256|storage_path|"review":|receipt-private:/);
    const [bad]=await metadata(tx=>tx`select dpg_agent_private.read_receipt_command_source(${key},${"0".repeat(64)},${args[0]}::date,${args[1]}::date) as payload`);
    assert.equal(bad.payload,null);
    await db`update dpg_agent_private.connections set scopes=array['work.read'] where id=${connection}`;
    try{assert.equal(await read(),null);}finally{await db`update dpg_agent_private.connections set scopes=${scopes} where id=${connection}`;}
    await assert.rejects(readReceiptBadRange, /activity range/i);
    function readReceiptBadRange(){return privateCall("read_receipt_command_source","$3::date,$4::date",["2020-01-01","2020-02-01"]);}
  });
  console.log("Native candidate groups:", passed, "passed,", failed, "failed");
  if (failed) process.exitCode = 1;
} finally {
  await db.end();
}
