import {costCases} from "./cost.mjs";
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
    "estimate-bundle-feedback",
    "estimate-revision-workflow",
    "estimate-revision-edits",
    "proposal-preview",
    "workforce-period-source",
    "workforce-schedule-preview",
    "workforce-reviewed-schedule",
    "workforce-crews",
    "crew-site-pins",
    "site-agenda",
    "site-schedule-agent",
    "workforce-hours-review",
    "project-labor-source",
    "receipt-allocation-report",
    "receipt-command-source",
    "purchase-evidence-search",
    "cost-workspace",
    "ask-inbox",
    "field-list-guard",
    "field-supply-plan",
    "field-fulfillment",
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
  await check("walkthrough selects one product, rejects stale choices and locks after signature", async () => {
    const id=randomUUID(),list=randomUUID();
    const options=JSON.stringify([{label:"Honed",supplier:"Test A",sku:"A1"},{label:"Sand",supplier:"Test B",sku:"B2",client_cents:450,source:"Test proposal"}]);
    await human(owner,async tx=>{
      await tx`insert into public.material_lists(id,project_id,title) values(${list},${project},'Walkthrough test')`;
      await tx`insert into public.material_list_items(id,material_list_id,name,quantity,unit) values(${id},${list},'Paver',600,'sf')`;
      await tx`update public.material_list_items set alternatives=${options}::text::jsonb where id=${id}`;
      await tx`update public.material_lists set stage='ready_for_walkthrough' where id=${list}`;
    });
    const sign=()=>human(owner,tx=>tx`update public.material_lists set stage='client_signed',client_signed_at=now() where id=${list}`);
    await assert.rejects(sign(),/Resolve material/);
    const choose=(n,revision)=>human(owner,tx=>tx`update public.material_list_items set selected_option=${n} where id=${id} and choice_revision=${revision} returning *`);
    await assert.rejects(choose(3,1),/Invalid walkthrough/);
    const [row]=await choose(2,1);
    assert.equal(row.vendor_name,"Test B");assert.equal(row.spec,"Sand · SKU B2");
    assert.equal(row.choice_by,owner);assert.equal(Number(row.quantity),600);
    assert.equal((await choose(1,1)).length,0);
    await sign();
    await assert.rejects(choose(1,2),/unsigned draft/);
  });
  await check("linked draft and signed material list protection", async () => {
    const order = randomUUID(), list = randomUUID();
    await human(owner, async tx => {
      await tx`insert into public.work_orders(id,work_order_number,title,project_id) values(${order},'DEMO-FIELD','Test scope',${project})`;
      await tx`insert into public.material_lists(id,title,work_order_id,project_id) values(${list},'Test choices',${order},${project})`;
      await tx`insert into public.material_list_items(material_list_id,name,quantity,unit) values(${list},'Test stone',12.5,'sq ft')`;
      await tx`update public.material_lists set stage='ready_for_walkthrough' where id=${list}`;
      await tx`update public.material_lists set stage='client_signed',client_signed_at=now() where id=${list}`;
    });
    await assert.rejects(human(owner, tx => tx`update public.material_list_items set quantity=5 where material_list_id=${list}`), /unsigned draft/);
    await assert.rejects(human(owner, tx => tx`update public.material_lists set stage='draft',client_signed_at=null where id=${list}`), /locked/);
    const [row] = await human(owner, tx => tx`select i.quantity,l.stage from public.material_list_items i join public.material_lists l on i.material_list_id=l.id where l.id=${list}`);
    assert.equal(Number(row.quantity),12.5);
    assert.equal(row.stage,"client_signed");
  });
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
  await check("approved receipt purchase evidence preserves missing units and rejects incomplete scopes",async()=>{
    const query=(term,vendor="",unit="")=>privateCall("search_purchase_evidence","$3::date,$4::date,$5,$6,$7,$8::integer",["2020-01-01","2020-01-01",term,vendor,unit,0]);
    const legacy=await query("00000000-0000-4000-8000-000000000011","Another synthetic supplier");
    assert.equal(legacy.total_lines,2);
    assert.ok(legacy.records.every(r=>r.evidence_status==="missing_quantity_or_unit"&&r.observed_rate===null));
    assert.equal((await query("00000000-0000-4000-8000-000000000010")).total_lines,0);
    assert.equal((await query("00000000-0000-4000-8000-000000000011","","EA")).total_lines,0);
    assert.equal((await query("%%")).total_lines,0);
    assert.doesNotMatch(JSON.stringify(legacy),/storage_path|source_sha256|receipt-private:/);
    await db`update dpg_agent_private.connections set scopes=array['finance.read'] where id=${connection}`;
    try{assert.equal(await query("pavers"),null);}finally{await db`update dpg_agent_private.connections set scopes=${scopes} where id=${connection}`;}
    await assert.rejects(()=>privateCall("search_purchase_evidence","$3::date,$4::date,$5,$6,$7,$8::integer",["2020-01-01","2022-01-01","pavers","","",0]),/Invalid purchase evidence search/);
  });
  await check("purchase evidence identifies candidate classes and distinguishes printed derived and mismatched rates",async()=>{
    const id=randomUUID(),sha="d".repeat(64),path=owner+"/"+id+"/"+sha+".png";
    const supplier="Synthetic Procurement Supplier",sku="SYN-PROC-001";
    const [vendor]=await db`insert into public.vendors(name) values(${supplier}) returning id`;
    const [category]=await db`insert into public.material_classes(name,default_unit_code) values('Synthetic Pavers','EA') returning id`;
    const [material]=await db`insert into public.materials(name,sku,material_class_id,default_unit_code,preferred_vendor_id) values('Synthetic Procurement Paver',${sku},${category.id},'EA',${vendor.id}) returning id`;
    const item={description:"Synthetic Procurement Paver",sku,quantity:"2",unit:"EA",unitPrice:"5.00",lineTotal:"10.00"};
    const review={vendor:supplier,date:"2020-01-02",receiptNumber:"PROCUREMENT-TEST",currency:"USD",items:[item,{...item,unitPrice:null,lineTotal:"12.00"},{...item,unitPrice:"3.00",lineTotal:"10.00"},{...item,quantity:null,unit:null,unitPrice:null,lineTotal:"4.00"}],subtotal:"36.00",tax:"0.00",discount:"0.00",otherCharges:"0.00",total:"36.00",warnings:[]};
    await human(owner,async tx=>{
      await tx`insert into storage.objects(bucket_id,name) values('expense-receipts',${path})`;
      await tx`select public.post_reviewed_expense(${id},${path},${sha},${JSON.stringify(review)}::text::jsonb,null,'Materials',false)`;
    });
    await assert.rejects(
      async () => { await db`update public.expenses set approval_status='approved' where id=${id}`; },
      /Active owner approval required/,
    );
    const [approved] = await human(owner, tx =>
      tx`update public.expenses set approval_status='approved' where id=${id}
         returning approved_by, approved_at`,
    );
    assert.equal(approved.approved_by, owner);
    assert.ok(approved.approved_at);
    const search=(unit="")=>privateCall("search_purchase_evidence","$3::date,$4::date,$5,$6,$7,$8::integer",["2020-01-02","2020-01-02",sku,supplier,unit,0]);
    const r=await search();
    assert.equal(r.total_lines,4);
    assert.deepEqual(r.records.map(x=>x.evidence_status),["printed_rate_reconciled","derived_line_rate","printed_price_mismatch","missing_quantity_or_unit"]);
    assert.deepEqual(r.records.map(x=>x.observed_rate===null?null:Number(x.observed_rate)),[5,6,null,null]);
    assert.equal(r.records[0].material_candidates[0].material_id,material.id);
    assert.equal(r.records[0].material_candidates[0].material_class,"Synthetic Pavers");
    assert.equal(r.records[0].vendor_candidates[0].vendor_id,vendor.id);
    assert.equal(r.records[0].material_candidates[0].same_default_unit,true);
    assert.equal((await search("ea")).total_lines,3);
    assert.equal((await search("SQFT")).total_lines,0);
  });
  await costCases({check,db,owner,human,privateCall,audit,project});
  await check("personal inbox binds requester, connection revision and execution; retries cannot replace answers",async()=>{
    const call=async(action,p,who=owner)=>(await human(who,tx=>tx`select public.ask_personal_agent(${action},${JSON.stringify({connection,...p})}::text::jsonb) result`))[0].result;
    const read=async(k=key)=>metadata(async tx=>(await tx`select dpg_agent_private.read_ask_inbox(${k},${digest}) result`)[0].result);
    const reply=async(id,text,exec)=>privateCall("reply_ask_turn","$3::uuid,$4::uuid,$5",[exec??await audit("reply_ask_turn"),id,text]);
    const question={id:randomUUID(),prompt:"Walk me through the platform."};
    await assert.rejects(()=>call("ask",question,randomUUID()),/Owner pilot/);
    await assert.rejects(()=>call("ask",{...question,connection:randomUUID()}),/unavailable/);
    assert.equal((await call("ask",question)).id,question.id);
    assert.equal((await call("ask",question)).replayed,true);
    await assert.rejects(()=>call("ask",{...question,prompt:"Changed"}),/conflict/);
    assert.equal((await read())[0].id,question.id);
    assert.equal(await read(randomUUID()),null);
    await assert.rejects(()=>reply(question.id,"Hello",randomUUID()),/audit/);
    const answer=await reply(question.id,"Hello");
    assert.equal((await reply(question.id,"Hello")).execution_id,answer.execution_id);
    await assert.rejects(()=>reply(question.id,"Replacement"),/Already answered/);
    assert.deepEqual(await read(),[]);
    assert.equal((await call("history",{}))[0].reply,"Hello");
    for(const change of ["cancel","expire","revision"]){
      const id=randomUUID();
      await call("ask",{...question,id});
      if(change==="cancel")await call("cancel",{id});
      if(change==="expire")await db`update dpg_agent_private.ask_turns set expires_at=now()-interval '1 minute' where id=${id}`;
      if(change==="revision")await db`update dpg_agent_private.ask_turns set revision=revision+1 where id=${id}`;
      assert.deepEqual(await read(),[]);
      await assert.rejects(()=>reply(id,"Too late"),/unavailable/);
    }
  });
  console.log("Native candidate groups:", passed, "passed,", failed, "failed");
  if (failed) process.exitCode = 1;
} finally {
  await db.end();
}
