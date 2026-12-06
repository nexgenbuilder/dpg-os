import type {createDurableRuntime} from "./durable-runtime.server";
import type {createDurableConsentStore} from "./durable-consent-store.server";
import type {createCompanyAgentAdmin} from "./company-agent-admin.server";
import {TASK_ACTION_TOOLS} from "./external-task-contract";
import {permitsTaskRequests,readOwnTaskRequests,decideExternalTask} from "./external-task.server";
import {hasEmployeeOperation,recognizedRoles} from "./employee-packs";
import { z } from "zod";
import { readAssistantContext } from "../assistant/context.server";
import { authorizeShortDelegation, type DelegationDependencies } from "./delegation.server";
import { readDelegationClaims } from "./delegation-crypto.server";
import { provisionPilotConnection, rotatePilotCredential, revokePilotConnection, type EmployeeLookup } from "./connections.server";
import { AGENT_CENTER_PATH, PILOT_SCOPE_OPTIONS, type AgentCenterSnapshot } from "./agent-center-contract";
import { OPERATION_METADATA } from "./metadata";
import { externalReadsVerified } from "./pilot-gates.server";
import { boundedBody, jsonResponse, MetadataBridgeError, classifyPilotFailure } from "./transport-utils";

const uuid = z.string().uuid();
const consent = z.literal(true);
const requestSchema = z.discriminatedUnion("action", [
  z.object({action:z.literal("create"),provider:z.enum(["muse","dots","claude","other"]),label:z.string().trim().min(1).max(100),scopes:z.array(z.string()).min(1).max(16),days:z.number().int().min(1).max(30),consent}).strict(),
  z.object({action:z.literal("create_durable"),provider:z.enum(["muse","dots","claude","other"]),label:z.string().trim().min(1).max(100),scopes:z.tuple([z.literal("work.read")]),consent}).strict(),
  z.object({action:z.literal("record_durable_consent"),connectionId:uuid,securityRevision:z.number().int().positive().max(2147483647),scopes:z.array(z.string()).min(1).max(9),consent}).strict(),
  z.object({action:z.literal("authorize"),connectionId:uuid,consent}).strict(),
  z.object({action:z.literal("expand_owner_scopes"),connectionId:uuid,scopes:z.array(z.string()).min(1).max(16),consent}).strict(),
  z.object({action:z.literal("rotate"),connectionId:uuid,consent}).strict(),
  z.object({action:z.literal("revoke"),connectionId:uuid,consent}).strict(),
  z.object({action:z.literal("company_disconnect"),connectionId:uuid,revision:z.number().int().positive().max(2147483647),reason:z.string().trim().min(1).max(300),consent}).strict(),
  z.object({action:z.literal("decide_task"),requestId:uuid,decision:z.enum(["APPROVED","REJECTED"]),consent}).strict(),
]);
const error = (status:number, code:string) => jsonResponse(status,{error:{code}});
export type AgentCenterDependencies = {
  delegation: DelegationDependencies;
  ownerPreviewAuthorize?:(connectionId:string,employeeId:string)=>Promise<boolean>;
  ownerPreviewExpandScopes?:(connectionId:string,employeeId:string,expectedRevision:number,scopes:readonly string[])=>Promise<boolean>;
  reader: (employeeId:string)=>Promise<Pick<AgentCenterSnapshot,"connections"|"activity">>;
  employeeLookup: EmployeeLookup;
  allowedOrigins: readonly string[];
  reviewedTools: readonly string[];
  teamMode?: boolean;
  taskActionsEnabled?: boolean;
  companyAdmin?:ReturnType<typeof createCompanyAgentAdmin>;
  /** Deliberately not injected by production runtime until the issuer is accepted. */
  durableConsent?:ReturnType<typeof createDurableConsentStore>;
  durableRuntime?:ReturnType<typeof createDurableRuntime>;
  nativeOAuthEnabled?:boolean;
  isDurableConnection?:(connectionId:string,employeeId:string)=>Promise<boolean>;
  allowRequest(request:Request):Promise<boolean>;
  /** Must independently verify recent human authorization, not an agent token. */
  verifyHumanMutation(request:Request, employeeId:string, sessionId:string):Promise<boolean>;
};
/** Human-only admin handler. No network registration in this commit. */
export function createAgentCenterHandler(deps:AgentCenterDependencies) {
  return async (request:Request):Promise<Response>=>{
    try {
      if(new URL(request.url).pathname!==AGENT_CENTER_PATH) return error(404,"NOT_FOUND");
      const origin=request.headers.get("origin");
      if(origin!==null&&!deps.allowedOrigins.includes(origin)) return error(403,"FORBIDDEN_ORIGIN");
      if(!(await deps.allowRequest(request))) return error(429,"RATE_LIMITED");
      if(request.method!=="GET"&&request.method!=="POST") return error(405,"METHOD_NOT_ALLOWED");
      if(request.method==="POST"&&(origin===null||!deps.allowedOrigins.includes(origin))) return error(403,"FORBIDDEN_ORIGIN");
      const bearer=request.headers.get("authorization")??"";
      if(!/^Bearer [^\s]+$/i.test(bearer)||bearer.length>16391) return error(401,"UNAUTHORIZED");
      const claims=readDelegationClaims(bearer.slice(7));
      if(!claims) return error(401,"UNAUTHORIZED");
      // JWT metadata is not trusted until Supabase authenticates the token.
      let ctx;
      try { ctx=await readAssistantContext(request); } catch { return error(401,"UNAUTHORIZED"); }
      if(claims.employeeId!==ctx.userId||claims.expiresAt<=Date.now()||!(deps.teamMode?recognizedRoles(ctx.roles).length>0:ctx.roles.includes("owner_admin"))) return error(403,deps.teamMode?"EMPLOYEE_ENROLLMENT_REQUIRED":"OWNER_REQUIRED");
      const employee=await deps.employeeLookup(ctx.userId);
      if(!employee?.active||employee.userId!==ctx.userId||!(deps.teamMode?recognizedRoles(employee.roles).length>0:employee.roles.includes("owner_admin"))) return error(403,deps.teamMode?"EMPLOYEE_ENROLLMENT_REQUIRED":"OWNER_REQUIRED");
      if(!(await deps.delegation.isSessionActive(ctx.userId,claims.sessionId))) return error(403,"FRESH_SESSION_REQUIRED");
      const effectiveRoles=recognizedRoles(ctx.roles).filter(r=>employee.roles.includes(r));
      if(!effectiveRoles.length)return error(403,"EMPLOYEE_PERMISSIONS_REQUIRED");
      const effectiveContext={...ctx,roles:effectiveRoles,isAdmin:effectiveRoles.includes("owner_admin")};
      const companyActor={employeeId:ctx.userId,sessionId:claims.sessionId};
      const companyAdmin=effectiveContext.isAdmin?deps.companyAdmin:undefined;
      const actionEnabled=deps.taskActionsEnabled===true&&permitsTaskRequests(effectiveRoles);
      const availableTools=[
       ...Object.entries(OPERATION_METADATA).filter(([name,m])=>m.risk!=="approval"&&(m.risk!=="draft"||!!deps.ownerPreviewAuthorize)&&deps.reviewedTools.includes(name)&&hasEmployeeOperation(effectiveRoles,name)).map(([name,m])=>({name,module:m.module,scopes:m.scopes,risk:m.risk})),
       ...(actionEnabled?TASK_ACTION_TOOLS.map(t=>({name:t.name,module:t.module,scopes:t.scopes,risk:t.risk})):[])
      ];
      const durableSetupEnabled=!!deps.durableRuntime?.reviewed.includes("my_work_summary")&&availableTools.some(t=>t.name==="my_work_summary");
      if(request.method==="GET"){
        const snapshot=await deps.reader(ctx.userId);
        const taskRequests=actionEnabled?await readOwnTaskRequests(effectiveContext):[];
        const companyAgents=companyAdmin?await companyAdmin.overview(companyActor):null;
        return jsonResponse(200,{...snapshot,...(companyAgents?{companyAgents}:{}),tools:availableTools,streamlinedOwnerPilot:!!deps.ownerPreviewAuthorize,durableRuntimeEnabled:!!deps.durableRuntime,nativeOAuthEnabled:deps.nativeOAuthEnabled===true,durableSetupEnabled,externalReadsEnabled:externalReadsVerified(),externalTaskRequestsEnabled:actionEnabled,taskRequests} satisfies AgentCenterSnapshot);
      }
      if(!(await deps.verifyHumanMutation(request,ctx.userId,claims.sessionId))) return error(403,"HUMAN_CONFIRMATION_REQUIRED");
      if(request.headers.get("content-type")?.split(";")[0]?.trim()!=="application/json") return error(415,"JSON_REQUIRED");
      let payload:unknown;
      try{payload=await boundedBody(request);}catch{return error(400,"INVALID_BODY");}
      const parsed=requestSchema.safeParse(payload);
      if(!parsed.success) return error(400,"INVALID_BODY");
      const input=parsed.data, store=deps.delegation.connections, now=Date.now();
      if(input.action==="company_disconnect"){
        if(!companyAdmin)return error(403,"COMPANY_ADMIN_REQUIRED");
        return await companyAdmin.disconnect(companyActor,input.connectionId,input.revision,input.reason)?jsonResponse(200,{ok:true}):error(409,"CONNECTION_CHANGED");
      }
      if(input.action==="create_durable"){
        if(!durableSetupEnabled||!deps.durableRuntime)return error(403,"DURABLE_AUTHORIZATION_DISABLED");
        const issued=await deps.durableRuntime.createConnection(ctx.userId,input.provider,input.label);
        return issued?jsonResponse(201,issued):error(409,"RENEWABLE_CREDENTIALS_UNAVAILABLE");
      }
      if(input.action==="create"){
        const scopes=new Set(PILOT_SCOPE_OPTIONS.map(s=>s.id as string));
        if(input.scopes.some(s=>!scopes.has(s)))return error(400,"INVALID_SCOPE");
        if(!availableTools.some(t=>t.scopes.every(s=>input.scopes.includes(s))))return error(409,"NO_REVIEWED_TOOLS");
        const permittedScopes=new Set(availableTools.flatMap(t=>[...t.scopes] as string[]));
        if(input.scopes.some(scope=>!permittedScopes.has(scope)))return error(400,"INVALID_SCOPE");
        const issued=await provisionPilotConnection(store,employee,{provider:input.provider,label:input.label,scopes:input.scopes,expiresAt:now+input.days*86400000},now,deps.teamMode===true);
        return jsonResponse(201,{connectionId:issued.connection.id,token:issued.token});
      }
      if(input.action==="decide_task"){
        if(!actionEnabled)return error(403,"ACTION_REQUESTS_DISABLED");
        const result=await decideExternalTask(effectiveContext,input.requestId,input.decision,id=>store.findByConnectionId(id));
        return result?jsonResponse(200,{ok:true,result}):error(409,"ACTION_REQUEST_UNAVAILABLE");
      }
      const connection=await store.findByConnectionId(input.connectionId);
      if(!connection||connection.employeeId!==employee.userId) return error(404,"CONNECTION_NOT_FOUND");
      if(input.action!=="revoke"&&deps.isDurableConnection&&await deps.isDurableConnection(connection.id,ctx.userId))return error(409,"DURABLE_CONNECTION_REQUIRES_NEW_SETUP");
      if(input.action==="record_durable_consent"){
        if(!deps.durableConsent)return error(403,"DURABLE_AUTHORIZATION_DISABLED");
        const allowedScopes=[...new Set(availableTools.flatMap(t=>[...t.scopes] as string[]))];
        if(!availableTools.some(t=>t.scopes.every(s=>input.scopes.includes(s))))return error(409,"NO_REVIEWED_TOOLS");
        return await deps.durableConsent.grant({employeeId:ctx.userId,connectionId:connection.id,securityRevision:input.securityRevision,approvedScopes:input.scopes,allowedScopes})
          ?jsonResponse(200,{ok:true,consentRecorded:true,accessEnabled:false}):error(409,"CONSENT_NOT_RECORDED");
      }
      if(input.action==="expand_owner_scopes"){
        if(deps.teamMode||!deps.ownerPreviewExpandScopes||!effectiveContext.isAdmin)return error(403,"OWNER_SCOPE_EXPANSION_DISABLED");
        const allowed=new Set(availableTools.flatMap(t=>[...t.scopes] as string[]));
        const known=new Set(PILOT_SCOPE_OPTIONS.map(s=>s.id as string));
        const next=[...new Set(input.scopes)].sort();
        if(next.length!==input.scopes.length||next.some(s=>!allowed.has(s)||!known.has(s))||connection.scopes.some(s=>!next.includes(s)))return error(400,"INVALID_SCOPE");
        if(connection.status!=="active"||connection.expiresAt<=now)return error(409,"CONNECTION_UNAVAILABLE");
        if(next.length===connection.scopes.length)return jsonResponse(200,{ok:true});
        return await deps.ownerPreviewExpandScopes(connection.id,employee.userId,connection.revision,next)?jsonResponse(200,{ok:true}):error(409,"CONNECTION_CHANGED");
      }
      if(input.action==="authorize"){
        const authorized=deps.ownerPreviewAuthorize?await deps.ownerPreviewAuthorize(connection.id,employee.userId):await authorizeShortDelegation(deps.delegation,request,connection.id);
        return authorized?jsonResponse(200,{ok:true}):error(409,"AUTHORIZATION_FAILED");
      }
      if(input.action==="rotate"){
        if(connection.expiresAt<=now)return error(409,"CONNECTION_EXPIRED");
        const issued=await rotatePilotCredential(store,employee,connection.id,Math.min(connection.expiresAt,now+30*86400000),now,deps.teamMode===true);
        return jsonResponse(200,issued);
      }
      return await revokePilotConnection(store,employee,connection.id,now,deps.teamMode===true)?jsonResponse(200,{ok:true}):error(409,"REVOCATION_FAILED");
    } catch (failure) {
      if(failure instanceof MetadataBridgeError)return error(503,failure.code);
      const code=classifyPilotFailure(failure)??"AGENT_CENTER_UNAVAILABLE";
      console.error("[DPG Agent Center]",code);
      return error(503,code);
    }
  };
}
