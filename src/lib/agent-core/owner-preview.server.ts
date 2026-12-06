import {z} from "zod";
import {rehearsalOperations} from "./rehearsal-operations.server";
import {parseAgentCredential} from "./credentials.server";
import {createPersistentConnectionStore,type MetadataDatabase,type MetadataSql} from "./persistence.server";
import type {ConnectionStore} from "./connections.server";
import type {Grant} from "./executor.server";
import {defineOperation,type OperationRegistry} from "./registry";
import {OPERATION_METADATA} from "./metadata";
import {EXECUTIVE_TOOLS} from "./executive-pack";
import {summarizeExecutiveSnapshot,summarizeExecutivePipeline,summarizeExecutiveProject,type ExecutiveInvoice,type ExecutivePayment,type ExecutiveExpense,type ExecutiveAward} from "./operations.server";
import type {ChangeOrderImpact} from "../estimating/calc";

const operations=EXECUTIVE_TOOLS.map(t=>t.name);
type ExecutiveOperation=typeof operations[number];
type OwnerGrant=Grant&{revision:number};
type Payload=Record<string,unknown>;

async function grantCurrent(tx:MetadataSql,connectionId:string,employeeId:string) {
 const rows=await tx.query<{id:string;revision:number}>(`select id,revision from dpg_agent_private.connections
 where id=$1::uuid and employee_id=$2::uuid and status='active' and expires_at>now()
 and dpg_agent_private.verify_cloud_owner_identity(employee_id,null,false) for update`,[connectionId,employeeId]);
 if(rows.length!==1)return false;
 const granted=await tx.query<{connection_id:string}>(`insert into dpg_agent_private.owner_preview_grants(connection_id,employee_id,connection_revision)
 values($1::uuid,$2::uuid,$3)
 on conflict(connection_id) do update set connection_revision=excluded.connection_revision,granted_at=now()
 where owner_preview_grants.employee_id=excluded.employee_id returning connection_id`,[connectionId,employeeId,rows[0]!.revision]);
 return granted.length===1;
}
const scopedDatabase=(tx:MetadataSql):MetadataDatabase=>({query:(statement,parameters)=>tx.query(statement,parameters),transaction:run=>run(tx)});
/** Human create/rotate consent and its corresponding credential commit atomically. */
export function createOwnerPreviewStore(db:MetadataDatabase):ConnectionStore {
 const base=createPersistentConnectionStore(db);
 return {...base,
  async create(record){
   await db.transaction(async tx=>{
    await createPersistentConnectionStore(scopedDatabase(tx)).create(record);
    if(!await grantCurrent(tx,record.connection.id,record.connection.employeeId))throw Error("Owner preview consent unavailable.");
   });
  },
  async rotate(id,employeeId,revision,credential,now){
   return db.transaction(async tx=>{
    if(!await createPersistentConnectionStore(scopedDatabase(tx)).rotate(id,employeeId,revision,credential,now))return false;
    if(!await grantCurrent(tx,id,employeeId))throw Error("Owner preview consent unavailable.");
    return true;
   });
  }
 };
}
export function createOwnerPreviewAuthorizer(db:MetadataDatabase) {
 return (connectionId:string,employeeId:string)=>db.transaction(tx=>grantCurrent(tx,connectionId,employeeId));
}
/** Called only after the Agent Center verifies the current human owner session.
 * Keep the opaque key and expiry, invalidate old revision-bound consent, and
 * bind the newly authorized scopes atomically. Never exposed as an agent tool. */
export function createOwnerPreviewScopeExpander(db:MetadataDatabase) {
 return async(connectionId:string,employeeId:string,expectedRevision:number,scopes:readonly string[])=>{
  if(!scopes.length||scopes.length>16||new Set(scopes).size!==scopes.length)return false;
  return db.transaction(async tx=>{
   const rows=await tx.query<{id:string}>(`update dpg_agent_private.connections c
    set scopes=$4::text[],revision=c.revision+1
    where c.id=$1::uuid and c.employee_id=$2::uuid and c.revision=$3::integer
      and c.status='active' and c.expires_at>now()
      and c.scopes <@ $4::text[]
      and dpg_agent_private.verify_cloud_owner_identity(c.employee_id,null,false)
      and exists(select 1 from dpg_agent_private.credentials k where k.connection_id=c.id and k.revoked_at is null and k.expires_at>now())
    returning c.id`,[connectionId,employeeId,expectedRevision,[...scopes].sort()]);
   if(rows.length!==1)return false;
   if(!await grantCurrent(tx,connectionId,employeeId))throw Error("Owner scope authorization unavailable.");
   return true;
  });
 };
}
function rows<T>(payload:Payload,key:string):T[]{
 const result=payload[key];
 if(!Array.isArray(result)||result.length>20000||result.some(x=>!x||typeof x!=="object"||Array.isArray(x)))throw Error("Incomplete owner report.");
 const ids=result.map(x=>x.id);
 if(ids.some(id=>typeof id!=="string")||new Set(ids).size!==ids.length)throw Error("Invalid owner report records.");
 return result as T[];
}
type ProjectMatch={id:string;name:string;project_code:string;city:string;contract_value:number;estimated_cost:number};
export function createOwnerPreviewRegistry(db:MetadataSql,reviewedTools:readonly string[]) {
 return async(grant:OwnerGrant,credential:unknown):Promise<OperationRegistry|null>=>{
  const parsed=parseAgentCredential(credential);
  if(!parsed)return null;
  async function read(operation:ExecutiveOperation|"discover",project:string|null=null):Promise<Payload|null>{
   const result=await db.query<{payload:Payload|null}>("select dpg_agent_private.read_owner_preview_report($1::uuid,$2,$3,$4) as payload",[parsed!.credentialId,parsed!.digest,operation,project]);
   const payload=result[0]?.payload;
   return payload&&typeof payload==="object"&&!Array.isArray(payload)?payload:null;
  }
  if((await read("discover"))?.["ok"]!==true)return null;
  const execute=async(name:ExecutiveOperation,project:string|null=null)=>{
   const payload=await read(name,project);
   if(!payload)throw Error("Owner grant is no longer available.");
   if(name==="business_snapshot")return summarizeExecutiveSnapshot({
     opportunities:rows(payload,"opportunities"),projects:rows(payload,"projects"),
     invoices:rows<ExecutiveInvoice>(payload,"invoices"),payments:rows<ExecutivePayment>(payload,"payments"),
     tasks:rows(payload,"tasks"),leads:rows(payload,"leads")
   });
   if(name==="sales_pipeline")return summarizeExecutivePipeline(rows(payload,"opportunities"));
   const matches=rows<ProjectMatch>(payload,"matches");
   if(!matches.length)return {found:false,message:"No matching project."};
   if(matches.length>1)return {found:false,ambiguous:true,candidates:matches.map(r=>({name:r.name,code:r.project_code,city:r.city})),message:"More than one project matches — ask which one is meant."};
   const award=payload["budget"];
   if(award!==null&&(!award||typeof award!=="object"||Array.isArray(award)))throw Error("Invalid project budget.");
   return summarizeExecutiveProject(matches[0]!,award as ExecutiveAward|null,rows<ExecutiveInvoice>(payload,"invoices"),rows<ExecutivePayment>(payload,"payments"),rows<ExecutiveExpense>(payload,"expenses"),rows<ChangeOrderImpact>(payload,"changeOrders"));
  };
  const registry:OperationRegistry={
    ...rehearsalOperations(db,credential),
    business_snapshot:defineOperation({description:"Company-wide snapshot for today: pipeline, projects, invoiced and collected amounts, overdue invoices and tasks.",inputSchema:z.object({}).strict(),execute:()=>execute("business_snapshot")}),
    sales_pipeline:defineOperation({description:"Sales pipeline by stage with counts, values, weighted value and quiet opportunities.",inputSchema:z.object({}).strict(),execute:()=>execute("sales_pipeline")}),
    project_financials:defineOperation({description:"Money on one project: awarded budget, costs, invoiced, collected, outstanding, change orders and margin.",inputSchema:z.object({project:z.string().min(1).max(200)}).strict(),execute:({project})=>execute("project_financials",project.trim())})
  };
  return Object.fromEntries(Object.entries(registry).filter(([name])=>reviewedTools.includes(name)&&Object.hasOwn(OPERATION_METADATA,name)&&OPERATION_METADATA[name as keyof typeof OPERATION_METADATA].scopes.every(scope=>grant.scopes.includes(scope))));
 };
}
