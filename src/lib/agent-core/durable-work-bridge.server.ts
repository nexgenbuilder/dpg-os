import {createHash,randomUUID} from "node:crypto";
import {createPlatformSessionVerifier} from "./platform-session.server";
import {allowedEmployeeOperations} from "./employee-packs";
import {OPERATION_METADATA,type OperationName} from "./metadata";
import {summarizeMyWork} from "./my-work";
import type {MetadataDatabase,MetadataSql} from "./persistence.server";
import type {createRenewableCredentialStore} from "./renewable-credentials.server";
import type {CurrentEmployee} from "./durable-authorization";

/** Resolve current scopes only from reviewed registered reads and fresh roles.
 * No session JWT or browser credential is needed. No approval writes exposed. */
export function createDurableEmployeeLookup(ownerId:string,teamMode:boolean,reviewedTools:readonly string[]){
 return async (tx:MetadataSql,employeeId:string):Promise<CurrentEmployee|null>=>{
  const employee=await createPlatformSessionVerifier(tx,ownerId,teamMode).employeeLookup(employeeId);
  if(!employee?.active||employee.userId!==employeeId)return null;
  const scopes=allowedEmployeeOperations(employee.roles).flatMap(name=>{
   const m=OPERATION_METADATA[name as OperationName];
   return m&&m.risk!=="approval"&&reviewedTools.includes(name)?[...m.scopes]:[];
  });
  return {userId:employeeId,active:true,enrolled:true,allowedScopes:[...new Set(scopes)].sort()};
 };
}
type WorkRows=Parameters<typeof summarizeMyWork>[1];
type Result={employeeId:string;connectionId:string;rows:WorkRows};
/** First durable business operation, server-only and not route-registered.
 * The SQL boundary rechecks credential, identity, scope and assignment with
 * restricted read-only grants. Application reauth suppresses stale results.
 * The SQL operation records its read audit atomically with data selection. */
export function createDurableWorkBridge(db:MetadataDatabase,keys:Pick<ReturnType<typeof createRenewableCredentialStore>,"authenticate">,reviewedTools:readonly string[],resource?:string){
 return async (token:unknown,input:unknown)=>{
  if(!reviewedTools.includes("my_work_summary")||typeof token!=="string"||token.length>110)return null;
  const match=/^dpg_access_v1\.([0-9a-f-]{36})\.[A-Za-z0-9_-]{43}$/.exec(token);
  if(!match||!match[1])return null;
  if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==0)return null;
  const grant=await keys.authenticate(token,resource);
  if(!grant?.scopes.includes("work.read"))return null;
  const executionId=randomUUID();
  const digest=createHash("sha256").update(token).digest("hex");
  const result=await db.query<{payload:Result|null}>("select dpg_agent_private.read_durable_my_work($1::uuid,$2,$3::uuid) as payload",[match[1],digest,executionId]);
  const data=result[0]?.payload;
  if(!data||data.employeeId!==grant.employeeId||data.connectionId!==grant.connectionId||!Array.isArray(data.rows)||data.rows.length>20000||
    data.rows.some(row=>row.assigned_to!==grant.employeeId))return null;
  const current=await keys.authenticate(token,resource);
  if(!current||current.employeeId!==grant.employeeId||current.connectionId!==grant.connectionId||current.securityRevision!==grant.securityRevision||!current.scopes.includes("work.read"))return null;
  return {version:"1.0.0",executionId,status:"completed" as const,result:summarizeMyWork(grant.employeeId,data.rows,new Date(current.issuedAt))};
 };
}
