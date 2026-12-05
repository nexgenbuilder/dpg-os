import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerPilotSmoke,STAGING_ORIGIN} from './owner-pilot-smoke.mjs';
const person='11111111-1111-4111-8111-111111111111';
const token='dpg_agent_v1.'+person+'.'+'x'.repeat(43);
const names=['business_snapshot','sales_pipeline','read_project_context','search_workspace','read_operational_priorities','create_invoice_bundle'];
const tools=names.map(name=>({name,inputSchema:{type:'object',additionalProperties:false},annotations:{readOnlyHint:name!=='create_invoice_bundle'}}));
function fixture({identity=person,seed='seed',omit=false,risk=false,readFailure=false}={}){
 const seen=[];
 const fetcher=async(url,opts)=>{
  assert.ok(url.startsWith(STAGING_ORIGIN+'/'));assert.equal(opts.redirect,'error');
  const path=new URL(url).pathname;
  const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
  if(path.endsWith('/bootstrap')){
   if(!opts.headers.authorization)return response({error:{code:'AUTH_MISSING'}},401);
   if(opts.headers.authorization==='Bearer invalid')return response({error:{code:'AUTH_MALFORMED'}},401);
   return response({data_source:seed,platform:{environment:'staging',mcp_endpoint:STAGING_ORIGIN+'/api/mcp'},identity:{person_id:identity,roles:['owner_admin']},connection:{mcp_protocol_version:'2025-11-25'},tools,snapshot_status:'available'});
  }
  if(path.endsWith('/health'))return response({ready:true,data_source:'seed'});
  const m=JSON.parse(opts.body);seen.push(m);
  const rpc=(result,status=200)=>response({jsonrpc:'2.0',id:m.id,...result},status);
  if(opts.headers['mcp-protocol-version']!=='2025-11-25')return rpc({error:{code:-32600}},400);
  if(m.method==='notifications/initialized')return new Response(null,{status:202});
  if(m.method==='initialize')return rpc({result:{protocolVersion:'2025-11-25'}});
  if(m.method==='tools/list')return rpc({result:{tools:omit?tools.slice(1):risk?tools.map(t=>({...t,annotations:{readOnlyHint:true}})):tools}});
  if(m.params.name==='not_a_dpg_operation')return rpc({result:{isError:true}});
  assert.ok(!m.params.name.startsWith('create_'));
  return rpc({result:{isError:readFailure,content:[{text:JSON.stringify({status:'completed',data_source:'seed',executionId:'fixture'})}]}});
 };
 return {fetcher,seen};
}
test('complete read-only acceptance and no draft invocation',async()=>{const f=fixture();const r=await ownerPilotSmoke({token,expectedPersonId:person,fetcher:f.fetcher});assert.equal(r.status,'passed');assert.equal(r.tool_count,6);assert.equal(r.checks.length,13);assert.ok(!JSON.stringify(r).includes(token));});
test('rejects the wrong owner or non-seed environment',async()=>{for(const config of [{identity:'other'},{seed:'live'}])await assert.rejects(ownerPilotSmoke({token,expectedPersonId:person,fetcher:fixture(config).fetcher}));});
test('rejects drift in catalog, write annotation or read result',async()=>{for(const config of [{omit:true},{risk:true},{readFailure:true}])await assert.rejects(ownerPilotSmoke({token,expectedPersonId:person,fetcher:fixture(config).fetcher}));});
test('does not make a network call without expected identity or valid key',async()=>{let calls=0;const fetcher=async()=>{calls++;};await assert.rejects(ownerPilotSmoke({token,fetcher}));await assert.rejects(ownerPilotSmoke({token:'wrong',expectedPersonId:person,fetcher}));assert.equal(calls,0);});
