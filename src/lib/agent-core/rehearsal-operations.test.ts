import {describe,it,expect,vi} from "vitest";
import {createAgentCredential} from "./credentials.server";
import {rehearsalOperations,REHEARSAL_READ_NAMES,REHEARSAL_DRAFT_NAMES} from "./rehearsal-operations.server";
import {discoverGrantedReads,discoverGrantedDrafts,executeGrantedDraft,executeGrantedRead} from "./executor.server";
import {operationInputSchema} from "./tool-schema";
import type {MetadataSql} from "./persistence.server";
const base=["crm.read","projects.read","finance.read","work.read","estimating.read","materials.read","workforce.read"];
const full=[...base,"finance.draft","estimating.draft","work.write"];
describe("Operational rehearsal permissions",()=>{
 it("publishes valid schemas for each workspace and draft action",()=>{
  const key=createAgentCredential();
  const registry=rehearsalOperations({query:vi.fn()} as unknown as MetadataSql,key.token);
  expect(Object.keys(registry).sort()).toEqual([...REHEARSAL_READ_NAMES,...REHEARSAL_DRAFT_NAMES].sort());
  for(const op of Object.values(registry))expect(operationInputSchema(op.inputSchema).type).toBe("object");
  expect(discoverGrantedReads(registry,base)).toHaveLength(25);
  expect(discoverGrantedDrafts(registry,base)).toHaveLength(0);
  expect(discoverGrantedDrafts(registry,full)).toHaveLength(9);
 });
 it("writes only on the explicit draft path with authorized scopes",async()=>{
  const key=createAgentCredential();
  const query=vi.fn(async()=>[{payload:{id:"fixture",status:"DRAFT",total:2500}}]);
  const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
  const grant={employeeId:"owner",connectionId:"connection",scopes:full};
  const input={record_id:"11111111-1111-4111-8111-111111111111",request_id:"fixture-0001",description:"Progress invoice",quantity:2,unit_price:1250};
  const audit=vi.fn(async()=>{});
  expect((await executeGrantedRead(registry,grant,"create_invoice_draft",input,audit)).status).toBe("rejected");
  expect((await executeGrantedDraft(registry,{...grant,scopes:base},"create_invoice_draft",input,audit)).status).toBe("rejected");
  expect(query).not.toHaveBeenCalled();
  expect((await executeGrantedDraft(registry,grant,"create_invoice_draft",input,audit)).status).toBe("completed");
  expect(query).toHaveBeenCalledTimes(1);
  expect(query).toHaveBeenCalledWith(expect.stringContaining("create_rehearsal_draft($1::uuid,$2,$3,$4::text::jsonb)"),[key.credentialId,key.digest,"create_invoice_draft",JSON.stringify(input)]);
 });
 it("does not advertise or execute with malformed credentials",()=>{
  expect(rehearsalOperations({query:vi.fn()} as unknown as MetadataSql,"invalid")).toEqual({});
 });
});

it("advertises bounded multi-line invoice input and sends one atomic command with the execution ID",async()=>{
 const key=createAgentCredential();
 const query=vi.fn(async()=>[{payload:{id:"fixture",status:"DRAFT",total:3250,line_count:2}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const operation=registry["create_invoice_bundle"]!;
 const schema=operationInputSchema(operation.inputSchema);
 expect(schema.properties?.["lines"]).toMatchObject({type:"array",minItems:1,maxItems:20,items:{type:"object",additionalProperties:false}});
 const input={project_id:"11111111-1111-4111-8111-111111111111",request_id:"bundle-fixture-1",milestone:"Progress",lines:[{description:"Materials",quantity:2,unit_price:1250},{description:"Labor",quantity:10,unit_price:75}]};
 await expect(operation.invoke({...input,lines:[]},{toolCallId:"fixture-execution"})).rejects.toThrow();
 expect(query).not.toHaveBeenCalled();
 expect(await operation.invoke(input,{toolCallId:"fixture-execution"})).toMatchObject({total:3250,line_count:2});
 expect(query).toHaveBeenCalledTimes(1);
 expect(query).toHaveBeenCalledWith(expect.stringContaining("create_invoice_bundle"),[key.credentialId,key.digest,"fixture-execution",JSON.stringify(input)]);
});

it("routes record search and daily priorities to bounded, permission-filtered database functions",async()=>{
 const key=createAgentCredential();
 const query=vi.fn(async()=>[{payload:{total:2,records:[]}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 await registry["search_workspace"]!.invoke({query:"Lafayette",module:"all",offset:0},{toolCallId:"search-test"});
 expect(query).toHaveBeenCalledWith(expect.stringContaining("search_rehearsal_records"),[key.credentialId,key.digest,"Lafayette","all",0]);
 await registry["read_operational_priorities"]!.invoke({},{toolCallId:"priorities-test"});
 expect(query).toHaveBeenCalledWith(expect.stringContaining("read_rehearsal_priorities"),[key.credentialId,key.digest]);
 await expect(registry["search_workspace"]!.invoke({query:"Lafayette",module:"auth.users",offset:0},{toolCallId:"invalid"})).rejects.toThrow();
 expect(query).toHaveBeenCalledTimes(2);
});

it("routes a bounded task plan only through the audited draft path",async()=>{
 const key=createAgentCredential();
 const query=vi.fn(async()=>[{payload:{created_count:2}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const grant={employeeId:"owner",connectionId:"connection",scopes:full};
 const task={title:"Review scope",description:"Check quantities",priority:"HIGH",due_at:"2027-01-01T12:00:00Z"};
 const input={related_type:"project",related_id:"11111111-1111-4111-8111-111111111111",request_id:"fixture-plan-1",tasks:[task,task]};
 const audit=vi.fn(async()=>{});
 expect(operationInputSchema(registry["create_task_batch"]!.inputSchema).properties?.["tasks"]).toMatchObject({minItems:1,maxItems:10});
 expect((await executeGrantedRead(registry,grant,"create_task_batch",input,audit)).status).toBe("rejected");
 expect((await executeGrantedDraft(registry,{...grant,scopes:base},"create_task_batch",input,audit)).status).toBe("rejected");
 expect((await executeGrantedDraft(registry,grant,"create_task_batch",{...input,tasks:[]},audit)).status).toBe("rejected");
 expect(query).not.toHaveBeenCalled();
 const result=await executeGrantedDraft(registry,grant,"create_task_batch",input,audit);
 expect(result.status).toBe("completed");
 expect(query).toHaveBeenCalledTimes(1);
 expect(query).toHaveBeenCalledWith(expect.stringContaining("create_rehearsal_task_batch"),[key.credentialId,key.digest,result.executionId,JSON.stringify(input)]);
 expect(audit).toHaveBeenCalledWith(expect.objectContaining({phase:"started",executionId:result.executionId}));
 expect(audit).toHaveBeenCalledWith(expect.objectContaining({phase:"completed",executionId:result.executionId}));
});

it("routes a batch of catalog lookups in one scoped query",async()=>{
 const key=createAgentCredential();const query=vi.fn(async()=>[{payload:{requests:[]}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const requests=[{kind:"MATERIAL",query:"Pavers",unit_code:"SQFT"},{kind:"LABOR",query:"Crew",unit_code:"HOUR"}];
 const grant={employeeId:"owner",connectionId:"connection",scopes:base};const audit=vi.fn(async()=>{});
 expect((await executeGrantedRead(registry,{...grant,scopes:["estimating.read"]},"find_estimate_rates",{requests},audit)).status).toBe("rejected");
 expect(query).not.toHaveBeenCalled();
 expect((await executeGrantedRead(registry,grant,"find_estimate_rates",{requests},audit)).status).toBe("completed");
 expect(query).toHaveBeenCalledTimes(1);
 expect(query).toHaveBeenCalledWith(expect.stringContaining("find_estimate_rates($1::uuid,$2,$3::text::jsonb)"),[key.credentialId,key.digest,JSON.stringify(requests)]);
});

it("uses the audited draft path and calculates the estimate summary server-side",async()=>{
 const key=createAgentCredential();const query=vi.fn(async()=>[{payload:{status:"DRAFT",verified:false}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const grant={employeeId:"owner",connectionId:"connection",scopes:full};const audit=vi.fn(async()=>{});
 const input={opportunity_id:"11111111-1111-4111-8111-111111111111",request_id:"fixture-estimate-1",name:"Patio",rate_selections:[],bundle:{selling_price:2000,targets:{materials:33.33,labor:33.33,profit:33.33},project_factors:[],scopes:[{name:"Patio",quantity:100,unit_code:"SQFT",execution_method:"SELF_PERFORM",commercial_class:"BASE",selection:"INCLUDED",factors:[],lines:[{line_type:"MATERIAL",responsibility:"DPG",description:"Pavers",quantity:100,unit_code:"SQFT",unit_cost:10,waste_factor:0.1,burden_factor:0,crew_size:1,duration:1,allowance_amount:null,basis:"ESTIMATED",source_ref:null,factors:[]}]}]}};
 expect((await executeGrantedRead(registry,grant,"create_estimate_bundle",input,audit)).status).toBe("rejected");
 expect((await executeGrantedDraft(registry,{...grant,scopes:base},"create_estimate_bundle",input,audit)).status).toBe("rejected");
 expect(query).not.toHaveBeenCalled();
 const r=await executeGrantedDraft(registry,grant,"create_estimate_bundle",input,audit);
 expect(r.status).toBe("completed");expect(query).toHaveBeenCalledTimes(1);
 expect(query).toHaveBeenCalledWith(expect.stringContaining("create_estimate_bundle($1::uuid,$2,$3::uuid,$4::text::jsonb,$5::text::jsonb)"),[key.credentialId,key.digest,r.executionId,expect.any(String),JSON.stringify({selling_price:2000,projected_cost:1100,projected_profit:900,margin_percent:45,markup_percent:81.82})]);
});

it("routes a reviewed source revision only through the audited draft path",async()=>{
 const key=createAgentCredential(),query=vi.fn(async()=>[{payload:{version_id:"new",status:"DRAFT"}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const grant={employeeId:"owner",connectionId:"connection",scopes:full},audit=vi.fn(async()=>{});
 const input={source_version_id:"11111111-1111-4111-8111-111111111111",source_fingerprint:"a".repeat(32),revision_reason:"Revise patio scope",request_id:"fixture-rev-1"};
 expect((await executeGrantedRead(registry,grant,"create_estimate_revision",input,audit)).status).toBe("rejected");
 expect((await executeGrantedDraft(registry,{...grant,scopes:base},"create_estimate_revision",input,audit)).status).toBe("rejected");
 expect(query).not.toHaveBeenCalled();
 const result=await executeGrantedDraft(registry,grant,"create_estimate_revision",input,audit);
 expect(result.status).toBe("completed");
 expect(query).toHaveBeenCalledWith(expect.stringContaining("create_estimate_revision"),[key.credentialId,key.digest,result.executionId,JSON.stringify(input)]);
});

it("requires workforce, finance and project read scopes and one bounded snapshot query",async()=>{
 const key=createAgentCredential();
 const query=vi.fn(async()=>[{payload:{as_of_date:"2026-12-08",generated_at:"2026-12-08T00:00:00Z",days:[],employees:[],projects:[]}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const grant={employeeId:"owner",connectionId:"connection",scopes:base},audit=vi.fn(async()=>{});
 const input={start_date:"2026-12-01",end_date:"2026-12-07"};
 for(const denied of ["workforce.read","finance.read","projects.read"])expect((await executeGrantedRead(registry,{...grant,scopes:base.filter(s=>s!==denied)},"read_workforce_period",input,audit)).status).toBe("rejected");
 expect(query).not.toHaveBeenCalled();
 await expect(registry["read_workforce_period"]!.invoke({...input,start_date:"2026-02-30"},{toolCallId:"invalid"})).rejects.toThrow();
 expect(query).not.toHaveBeenCalled();
 const result=await executeGrantedRead(registry,grant,"read_workforce_period",input,audit);
 expect(result.status).toBe("completed");
 expect(query).toHaveBeenCalledTimes(1);
 expect(query).toHaveBeenCalledWith(expect.stringContaining("read_workforce_period_source"),[key.credentialId,key.digest,input.start_date,input.end_date]);
});

it("previews the full schedule with one scoped read and rejects invalid input before querying",async()=>{
 const employee="11111111-1111-4111-8111-111111111111";
 const key=createAgentCredential(),query=vi.fn(async()=>[{payload:{as_of_date:"2026-12-05",generated_at:"2026-12-05T12:00:00Z",employees:[{id:employee,name:"Demo employee",is_active:true,hourly_rate_cents:2500,burden_bps:2000}],project:null,existing_days:[],closed_dates:[]}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token),grant={employeeId:"owner",connectionId:"connection",scopes:base},audit=vi.fn(async()=>{});
 const input={employee_ids:[employee],dates:["2026-12-07"],project_id:null,minutes:480};
 for(const denied of ["workforce.read","finance.read","projects.read"])expect((await executeGrantedRead(registry,{...grant,scopes:base.filter(s=>s!==denied)},"preview_workforce_schedule",input,audit)).status).toBe("rejected");
 await expect(registry["preview_workforce_schedule"]!.invoke({...input,employee_ids:[employee,employee]},{toolCallId:"invalid"})).rejects.toThrow();
 expect(query).not.toHaveBeenCalled();
 const result=await executeGrantedRead(registry,grant,"preview_workforce_schedule",input,audit);
 expect(result.status).toBe("completed");expect(query).toHaveBeenCalledTimes(1);
 expect(query).toHaveBeenCalledWith(expect.stringContaining("read_workforce_schedule_source"),[key.credentialId,key.digest,[employee],input.dates,null,480]);
});

it("expense discovery requires both scopes and validates the date range before the fixed read",async()=>{
 const key=createAgentCredential(),query=vi.fn(async()=>[{payload:{total:0,records:[]}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token),grant={employeeId:"owner",connectionId:"connection",scopes:base},audit=vi.fn(async()=>{});
 const input={start_date:"2026-12-01",end_date:"2026-12-05",query:" supplier ",approval_status:"all",attribution:"all",project_id:null,receipt:"all",offset:0};
 for(const denied of ["finance.read","projects.read"])expect((await executeGrantedRead(registry,{...grant,scopes:base.filter(s=>s!==denied)},"search_expenses",input,audit)).status).toBe("rejected");
 await expect(registry["search_expenses"]!.invoke({...input,start_date:"2026-02-30"},{toolCallId:"invalid"})).rejects.toThrow();
 expect(query).not.toHaveBeenCalled();
 expect((await executeGrantedRead(registry,grant,"search_expenses",input,audit)).status).toBe("completed");
 expect(query).toHaveBeenCalledTimes(1);
 expect(query).toHaveBeenCalledWith(expect.stringContaining("search_expenses"),[key.credentialId,key.digest,input.start_date,input.end_date,"supplier","all","all",null,"all",0]);
});

it("publishes receipt inspection with a required nullable assignments field and validates UUIDs before querying",async()=>{
 const key=createAgentCredential(),query=vi.fn();
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const schema=operationInputSchema(registry["read_posted_receipt"]!.inputSchema);
 expect(schema.required).toContain("assignments");
 expect(schema.properties?.["assignments"]?.anyOf?.[1]).toEqual({type:"null"});
 await expect(registry["read_posted_receipt"]!.invoke({expense_id:"x".repeat(36),assignments:null},{toolCallId:"invalid"})).rejects.toThrow();
 expect(query).not.toHaveBeenCalled();
});

it("routes receipt oversight through a single finance-scoped metadata read and validates dates",async()=>{
 const key=createAgentCredential(),query=vi.fn(async()=>[{payload:{asOf:"2026-12-07T00:00:00Z",drafts:[],activity:[],missingReceiptReferences:3}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const grant={employeeId:"owner",connectionId:"connection",scopes:base},audit=vi.fn(async()=>{});
 const input={start_date:"2026-12-01",end_date:"2026-12-07",queue_offset:0,activity_offset:0};
 expect((await executeGrantedRead(registry,{...grant,scopes:["crm.read"]},"read_receipt_command",input,audit)).status).toBe("rejected");
 await expect(registry["read_receipt_command"]!.invoke({...input,start_date:"2026-02-30"},{toolCallId:"invalid"})).rejects.toThrow();
 expect(query).not.toHaveBeenCalled();
 expect(await registry["read_receipt_command"]!.invoke(input,{toolCallId:"receipt-triage"})).toMatchObject({summary:{total:0},missing_receipt_references:3,queue:{total:0,next_offset:null}});
 expect(query).toHaveBeenCalledWith(expect.stringContaining("read_receipt_command_source"),[key.credentialId,key.digest,input.start_date,input.end_date]);
});

it("requires materials and finance scopes for literal purchase evidence and rejects invalid ranges before SQL",async()=>{
 const key=createAgentCredential(),query=vi.fn(async()=>[{payload:{total_lines:0,records:[]}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const grant={employeeId:"owner",connectionId:"connection",scopes:base},audit=vi.fn(async()=>{});
 const input={start_date:"2026-12-01",end_date:"2026-12-08",query:" pavers ",vendor:"",unit:"",offset:0};
 for(const scope of ["finance.read","materials.read"])expect((await executeGrantedRead(registry,{...grant,scopes:base.filter(s=>s!==scope)},"search_purchase_evidence",input,audit)).status).toBe("rejected");
 for(const invalid of [{...input,start_date:"2026-02-30"},{...input,end_date:"2028-01-01"},{...input,query:"  "}])await expect(registry["search_purchase_evidence"]!.invoke(invalid,{toolCallId:"invalid"})).rejects.toThrow();
 expect(query).not.toHaveBeenCalled();
 expect((await executeGrantedRead(registry,grant,"search_purchase_evidence",input,audit)).status).toBe("completed");
 expect(query).toHaveBeenCalledWith(expect.stringContaining("search_purchase_evidence"),[key.credentialId,key.digest,input.start_date,input.end_date,"pavers","","",0]);
});

it("cost desk requires scoped read and draft paths and blocks owner decisions",async()=>{
 const key=createAgentCredential();
 const query=vi.fn(async()=>[{payload:{status:"pending"}}]);
 const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
 const grant={employeeId:"owner",connectionId:"connection",scopes:full};
 const audit=vi.fn(async()=>{});
 const read={mode:"queue",query:"",document_id:"",offset:0};
 const proposal={request_id:"synthetic-case",document_id:"11111111-1111-4111-8111-111111111111",revision:0,
  supplier:"Synthetic Yard",vendor_id:"",reference:"A",currency:"USD",date:"2026-01-01",total:"2",adjustment:"0",rationale:"Needs matching",
  lines:[{locator:"row 1",description:"Demo",sku:"ABC",quantity:"1",unit:"EA",unit_price:"2",amount:"2",material_id:"",factor:"1",canonical_unit:"EA",conversion_basis:""}]};
 for(const scope of ["finance.read","materials.read","projects.read","estimating.read"]){
  const restricted={...grant,scopes:full.filter(s=>s!==scope)};
  expect((await executeGrantedRead(registry,restricted,"read_cost_workspace",read,audit)).status).toBe("rejected");
 }
 expect((await executeGrantedRead(registry,grant,"read_cost_workspace",{...read,mode:"approve_rate"},audit)).status).toBe("rejected");
 expect((await executeGrantedDraft(registry,{...grant,scopes:base},"propose_cost_mapping",proposal,audit)).status).toBe("rejected");
 expect((await executeGrantedDraft(registry,grant,"propose_cost_mapping",{...proposal,decision:"approved"},audit)).status).toBe("rejected");
 expect(query).not.toHaveBeenCalled();
 expect((await executeGrantedRead(registry,grant,"read_cost_workspace",read,audit)).status).toBe("completed");
 expect((await executeGrantedRead(registry,grant,"read_cost_workspace",{...read,mode:"supply_plan",query:"11111111-1111-4111-8111-111111111111"},audit)).status).toBe("completed");
 const saved=await executeGrantedDraft(registry,grant,"propose_cost_mapping",proposal,audit);
 expect(saved.status).toBe("completed");
 expect(query).toHaveBeenLastCalledWith(expect.stringContaining("propose_cost_mapping"),[key.credentialId,key.digest,saved.executionId,expect.any(String)]);
});
