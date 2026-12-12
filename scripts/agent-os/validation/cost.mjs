import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

export async function costCases({check,db,owner,human,privateCall,audit,project}) {
  const rpc=async(action,p,user=owner)=>(await human(user, tx=>tx`select public.cost_workspace(${action},${JSON.stringify(p)}::text::jsonb) result`))[0].result;
  const read=(mode,p={})=>privateCall("read_cost_workspace","$3::text::jsonb",[JSON.stringify({mode,...p})]);
  const submit=async(p,execution)=>privateCall("propose_cost_mapping","$3::uuid,$4::text::jsonb",[execution??await audit("propose_cost_mapping"),JSON.stringify(p)]);
  const batch_id=randomUUID();
  const upload=(text,kind="supplier_invoice",share_source=true)=>rpc("upload",{batch_id,filename:"synthetic.csv",kind,project_id:project,share_source,base64:Buffer.from(text).toString("base64")});
  await check("private batch, source consent, duplicate bytes and role gate", async()=>{
    await assert.rejects(()=>rpc("read",{mode:"queue"},randomUUID()),/administrator/);
    const d=await upload("private","quote",false);
    assert.equal((await upload("private")).duplicate,true);
    assert.equal((await read("queue",{query:batch_id})).length,1);
    await assert.rejects(()=>read("source",{document_id:d.id}),/unavailable/);
    assert.equal((await upload("shared")).batch_id,batch_id);
    assert.equal((await read("source",{document_id:(await upload("shared")).id})).text,"shared");
  });
  await check("agent mapping, owner return, reconciliation, normalization and rate snapshot",async()=>{
    const [{id:vendor_id}]=await db`insert into public.vendors(name) values('Synthetic Yard') returning id`;
    const [{id:material_id}]=await db`insert into public.materials(name,default_unit_code) values('Synthetic Block','EA') returning id`;
    const [{today}]=await db`select current_date::text today`;
    const first=await upload("first");
    const line={material_id,description:"Block",locator:"row 1",sku:"DEMO-A",quantity:"2",unit:"BOX",canonical_unit:"EA",conversion_basis:"10 per box",factor:"10",amount:"20",unit_price:"10"};
    const base={document_id:first.id,revision:0,request_id:randomUUID(),vendor_id,supplier:"Synthetic Yard",reference:"A",date:today,currency:"USD",adjustment:"1",total:"20",lines:[line]};
    await assert.rejects(()=>submit(base,randomUUID()),/audit/);
    const pending=await submit(base);
    assert.equal((await submit(base)).replayed,true);
    assert.equal((await read("review",{document_id:first.id}))[0].id,pending.review_id);
    await assert.rejects(()=>rpc("approve_mapping",pending),/reconcile/);
    assert.equal((await read("mappings")).length,0);
    await rpc("return",{...pending,note:"Check tax"});
    const corrected={...base,revision:1,total:"21",request_id:randomUUID()};
    const accepted=await submit(corrected);
    await rpc("approve_mapping",accepted);
    await assert.rejects(()=>rpc("approve_mapping",accepted),/changed/);
    const [single]=await read("rates");
    await assert.rejects(()=>rpc("approve_rate",single),/two distinct/);
    const propose=async(name,kind,changes={})=>submit({...base,document_id:(await upload(name,kind)).id,request_id:randomUUID(),reference:name,total:"31",lines:[{...line,amount:"30",unit_price:"30",quantity:"1"}],...changes});
    await rpc("approve_mapping",await propose("list","material_list"));
    assert.equal((await read("lines",{query:project})).length,2);
    assert.equal((await read("rates"))[0].samples,1);
    const conflict=await propose("conflict","receipt",{lines:[{...line,factor:"8"}]});
    await assert.rejects(()=>rpc("approve_mapping",conflict),/conflict/);
    await rpc("approve_mapping",await propose("second","receipt"));
    const [rate]=await read("rates");
    assert.equal(rate.rate,1.666667);
    assert.equal(rate.samples,2);
    await rpc("approve_rate",rate);
    assert.ok((await read("rates"))[0].reviewed_at);
    const duplicate=await propose("copy","supplier_invoice");
    await assert.rejects(()=>rpc("approve_mapping",duplicate),/duplicate/);
    assert.equal((await read("mappings"))[0].factor,10);
  });
}
