import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

// Only the known seed-only preview host; changes require explicit source review.
export const STAGING_ORIGIN = 'https://dpg-agent-staging-git-migration-independent-c6fe8a-nexgen-c282.vercel.app';
const PROTOCOL = '2025-11-25';
const required = ['business_snapshot','sales_pipeline','read_project_context','search_workspace','read_operational_priorities'];
const draftTools = new Set(['create_bid_draft','create_invoice_draft','create_invoice_bundle','create_task_batch','create_estimate_bundle']);
function check(condition, name) { if (!condition) throw new Error(name); }
function names(tools) { return tools.map(t=>t.name).sort(); }
function same(a,b) { return JSON.stringify(a)===JSON.stringify(b); }

/** Read-only acceptance; only nonbusiness connection contact/audit may be recorded by server. */
export async function ownerPilotSmoke({token, fetcher=fetch, expectedPersonId, now=()=>performance.now()}) {
  check(typeof token==='string' && /^dpg_agent_v1\.[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/.test(token),'Valid staging operator key required');
  check(typeof expectedPersonId==='string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(expectedPersonId),'Expected Dave staging person ID required');
  const evidence=[];
  let id=0;
  async function request(path,{auth=token,body,protocol=PROTOCOL,status=200,label}={}) {
    const headers={accept:'application/json, text/event-stream'};
    if(auth)headers.authorization='Bearer '+auth;
    if(body!==undefined){headers['content-type']='application/json';headers['mcp-protocol-version']=protocol;}
    const start=now();
    let response;
    try { response=await fetcher(STAGING_ORIGIN+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000),cache:'no-store'}); }
    catch { throw new Error(label+': network/redirect failure'); }
    check(response.status===status,label+': unexpected HTTP '+response.status);
    evidence.push({check:label,http:response.status,ms:Math.round(now()-start)});
    if(status===202)return null;
    check((response.headers.get('content-type')??'').includes('application/json'),label+': expected JSON response');
    try { return await response.json(); } catch { throw new Error(label+': invalid JSON'); }
  }
  async function rpc(method,params,label,{protocol=PROTOCOL,status=200,notification=false}={}) {
    const requestId=++id;
    const body={jsonrpc:'2.0',method,params,...(notification?{}:{id:requestId})};
    const r=await request('/api/mcp',{body,label,protocol,status});
    if(notification)return null;
    check(r?.jsonrpc==='2.0'&&r.id===requestId,label+': mismatched response');
    return r;
  }
  const missing=await request('/api/agent/v1/bootstrap',{auth:null,status:401,label:'Missing key denied'});
  check(missing?.error?.code==='AUTH_MISSING','Missing key error mismatch');
  const malformed=await request('/api/agent/v1/bootstrap',{auth:'invalid',status:401,label:'Malformed key denied'});
  check(malformed?.error?.code==='AUTH_MALFORMED','Malformed key error mismatch');
  const pack=await request('/api/agent/v1/bootstrap',{label:'Authenticated bootstrap'});
  check(pack?.data_source==='seed'&&pack.platform?.environment==='staging','Not a seed-only staging response');
  check(pack.identity?.person_id===expectedPersonId&&pack.identity?.roles?.includes('owner_admin'),'Unexpected owner identity');
  check(pack.connection?.mcp_endpoint===undefined||pack.connection.mcp_endpoint===STAGING_ORIGIN+'/api/mcp','Unexpected MCP connection endpoint');
  check(pack.platform?.mcp_endpoint===STAGING_ORIGIN+'/api/mcp'&&pack.connection?.mcp_protocol_version===PROTOCOL,'Unexpected MCP route/version');
  check(Array.isArray(pack.tools)&&required.every(n=>pack.tools.some(t=>t.name===n)),'Required read catalog missing');
  check(pack.snapshot_status==='available','Owner snapshot unavailable');
  const health=await request('/api/agent/v1/health',{label:'Authenticated health'});
  check(health?.ready===true&&health.data_source==='seed','Staging readiness missing');
  const init=await rpc('initialize',{protocolVersion:PROTOCOL,capabilities:{},clientInfo:{name:'dpg-owner-smoke',version:'1.0.0'}},'MCP initialization');
  check(init.result?.protocolVersion===PROTOCOL,'MCP protocol mismatch');
  await rpc('notifications/initialized',{},'MCP initialized notification',{status:202,notification:true});
  const listed=await rpc('tools/list',{},'MCP tool discovery');
  const tools=listed.result?.tools;
  check(Array.isArray(tools)&&same(names(tools),names(pack.tools))&&new Set(names(tools)).size===tools.length,'Bootstrap/MCP catalog mismatch');
  for(const tool of tools){
    const match=pack.tools.find(t=>t.name===tool.name);
    check(same(tool.inputSchema,match.inputSchema),'Schema parity mismatch: '+tool.name);
    check(tool.annotations?.readOnlyHint===!draftTools.has(tool.name),'Risk annotation mismatch: '+tool.name);
  }
  for(const [name,args] of [['business_snapshot',{}],['sales_pipeline',{}],['read_operational_priorities',{}],['search_workspace',{query:'DEMO',module:'projects',offset:0}]]){
    const r=await rpc('tools/call',{name,arguments:args},'Read '+name);
    check(r.result?.isError===false,'Read failed: '+name);
    let payload;try{payload=JSON.parse(r.result.content[0].text);}catch{throw new Error('Invalid tool result: '+name);}
    check(payload.status==='completed'&&payload.data_source==='seed'&&typeof payload.executionId==='string','Unverified execution: '+name);
  }
  const unknown=await rpc('tools/call',{name:'not_a_dpg_operation',arguments:{}},'Unknown operation denied');
  check(unknown.result?.isError===true,'Unknown operation unexpectedly allowed');
  const wrong=await rpc('tools/list',{},'Wrong protocol denied',{status:400,protocol:'2000-01-01'});
  check(!!wrong.error,'Wrong protocol unexpectedly allowed');
  return {status:'passed',environment:'seed-only staging',tool_count:tools.length,checks:evidence,limitations:['No business writes, revocation, narrow-scope or actual Muse client test performed','Timing includes network and is not a benchmark']};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try { console.log(JSON.stringify(await ownerPilotSmoke({token:process.env.DPG_STAGING_OPERATOR_KEY,expectedPersonId:process.env.DPG_EXPECTED_PERSON_ID}),null,2)); }
  catch(error){console.error('Owner pilot failed: '+error.message);process.exitCode=1;}
}
