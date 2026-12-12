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
  await check("signed demand reconciles with reviewed SKU and pack evidence for staff and agents",async()=>{
    const list=randomUUID();
    const plan=async(user=owner,offset=0)=>(await human(user,tx=>tx`select public.field_supply_plan(${list},${offset}) result`))[0].result;
    await assert.rejects(()=>plan(randomUUID()),/Project write/);
    const cases=[
      ["Synthetic Yard","DEMO-A","EA",21,"packaged"],
      ["Synthetic Yard","DEMO-A","EA",20,"packaged"],
      ["Synthetic Yard","DEMO-A","SF",20,"unit_conflict"],
      ["Synthetic Yard","demo-a","EA",3,"sku_unknown"],
      ["Other Yard","DEMO-A","EA",9,"supplier_unknown"]
    ];
    await human(owner,async tx=>{
      await tx`insert into public.material_lists(id,title,project_id) values(${list},'Synthetic sourcing',${project})`;
      for(const [idx,[supplier,sku,unit,qty]] of cases.entries()){
        const opts=JSON.stringify([{supplier,sku,label:"Honed"},{supplier,sku:"Other",label:"Brushed"}]);
        await tx`insert into public.material_list_items(material_list_id,name,unit,quantity,sort_order,alternatives)
        values(${list},'Test block',${unit},${qty},${idx},${opts}::text::jsonb)`;
      }
      await tx`update public.material_lists set stage='ready_for_walkthrough' where id=${list}`;
      await tx`update public.material_list_items set selected_option=1 where material_list_id=${list}`;
    });
    assert.deepEqual(await plan(),[]);
    await human(owner,tx=>tx`update public.material_lists set stage='client_signed',client_signed_at=now() where id=${list}`);
    const lines=await plan();
    assert.deepEqual(lines.map(l=>l.status),cases.map(c=>c[4]));
    assert.equal(lines[0].purchase_quantity,"3");
    assert.equal(lines[0].purchase_unit,"BOX");
    assert.equal(lines[0].surplus,"9");
    assert.equal(lines[1].purchase_quantity,"2");
    assert.ok(lines.slice(2).every(l=>!Object.hasOwn(l,"purchase_quantity")));
    assert.deepEqual(await plan(owner,5),[]);
    const agent=await read("supply_plan",{query:project,offset:0});
    assert.deepEqual(agent.filter(l=>l.list_id===list),lines);
    assert.deepEqual(await read("supply_plan",{query:randomUUID(),offset:0}),[]);
    assert.ok(!JSON.stringify(lines).includes("client_cents"));
    const item=lines[0].item_id, review=lines[0].source_review;
    const post=async(revision,kind,qty,ref,user=owner,target=item)=>(
      await human(user,tx=>tx`select public.record_field_fulfillment(${target},${revision},${kind},${qty},${ref},${review}) result`))[0].result;
    await assert.rejects(()=>post(0,"request","3","R1",randomUUID()),/permissions/);
    await assert.rejects(()=>post(0,"request","3","R1",owner,lines[2].item_id),/mapping/);
    await assert.rejects(()=>post(0,"request","3.5","R1"),/exceeds/);
    await assert.rejects(()=>post(0,"request","1.5","R1"),/whole packages/);
    const draft=await post(0,"request","3","R1");
    assert.equal(draft.awaiting_order,"3");
    assert.deepEqual(await post(0,"request","3","R1"),draft);
    await assert.rejects(()=>post(1,"received","1","D0"),/outstanding/);
    await post(1,"ordered","3","PO-1");
    const two=await Promise.allSettled([post(2,"received","2","D1"),post(2,"received","2","D2")]);
    assert.equal(two.filter(x=>x.status==="fulfilled").length,1);
    assert.equal((await plan())[0].fulfillment.awaiting_delivery,"1");
    await assert.rejects(()=>post(3,"received","2","D3"),/outstanding/);
    await post(3,"received","1","D3");
    await assert.rejects(()=>post(4,"returned","4","RT1"),/net deliveries/);
    assert.equal((await post(4,"returned","2","RT1")).awaiting_credit,"2");
    await assert.rejects(()=>post(5,"credited","3","CR1"),/uncredited/);
    const state=await post(5,"credited","1","CR1");
    assert.equal(state.net_received,"1");
    assert.equal(state.awaiting_credit,"1");
    assert.equal(state.recent.length,6);
    const updated=await read("supply_plan",{query:project,offset:0});
    assert.deepEqual(updated.find(x=>x.item_id===item).fulfillment,state);
    await db`update public.vendors set name='Synthetic Yard Holdings' where id=${lines[0].vendor_id}`;
    const [frozen,alias]=await plan();
    assert.equal(frozen.mapping_changed,true);
    assert.equal(frozen.vendor,"Synthetic Yard");
    assert.equal(alias.vendor,"Synthetic Yard Holdings");
    assert.equal(alias.purchase_quantity,"2");
    await db`insert into public.vendors(name) values('SYNTHETIC YARD')`;
    assert.equal((await plan())[1].status,"supplier_conflict");
  });
}
