import { z } from "zod";
import { readAssistantContext } from "../assistant/context.server";
import { authorizeShortDelegation, type DelegationDependencies } from "./delegation.server";
import { readDelegationClaims } from "./delegation-crypto.server";
import { provisionPilotConnection, rotatePilotCredential, revokePilotConnection, type EmployeeLookup } from "./connections.server";
import { AGENT_CENTER_PATH, PILOT_SCOPE_OPTIONS, type AgentCenterSnapshot } from "./agent-center-contract";
import { OPERATION_METADATA } from "./metadata";
import { externalReadsVerified } from "./pilot-gates.server";
import { boundedBody, jsonResponse } from "./transport-utils";

const uuid = z.string().uuid();
const consent = z.literal(true);
const requestSchema = z.discriminatedUnion("action", [
  z.object({action:z.literal("create"),provider:z.enum(["muse","dots","claude","other"]),label:z.string().trim().min(1).max(100),scopes:z.array(z.string()).min(1).max(8),days:z.number().int().min(1).max(30),consent}).strict(),
  z.object({action:z.literal("authorize"),connectionId:uuid,consent}).strict(),
  z.object({action:z.literal("rotate"),connectionId:uuid,consent}).strict(),
  z.object({action:z.literal("revoke"),connectionId:uuid,consent}).strict(),
]);
const error = (status:number, code:string) => jsonResponse(status,{error:{code}});
export type AgentCenterDependencies = {
  delegation: DelegationDependencies;
  reader: (employeeId:string)=>Promise<Pick<AgentCenterSnapshot,"connections"|"activity">>;
  employeeLookup: EmployeeLookup;
  allowedOrigins: readonly string[];
  reviewedTools: readonly string[];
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
      if(claims.employeeId!==ctx.userId||claims.expiresAt<=Date.now()||!ctx.isAdmin||
          !(await deps.delegation.isSessionActive(ctx.userId,claims.sessionId))) return error(403,"OWNER_REQUIRED");
      const employee=await deps.employeeLookup(ctx.userId);
      if(!employee?.active||employee.userId!==ctx.userId||!employee.roles.includes("owner_admin")) return error(403,"OWNER_REQUIRED");
      if(request.method==="GET"){
        const snapshot=await deps.reader(ctx.userId);
        const tools=Object.entries(OPERATION_METADATA).filter(([name,m])=>m.risk!=="approval"&&deps.reviewedTools.includes(name))
          .map(([name,m])=>({name,module:m.module,scopes:m.scopes,risk:m.risk}));
        return jsonResponse(200,{...snapshot,tools,externalReadsEnabled:externalReadsVerified()} satisfies AgentCenterSnapshot);
      }
      if(!(await deps.verifyHumanMutation(request,ctx.userId,claims.sessionId))) return error(403,"HUMAN_CONFIRMATION_REQUIRED");
      if(request.headers.get("content-type")?.split(";")[0]?.trim()!=="application/json") return error(415,"JSON_REQUIRED");
      let payload:unknown;
      try{payload=await boundedBody(request);}catch{return error(400,"INVALID_BODY");}
      const parsed=requestSchema.safeParse(payload);
      if(!parsed.success) return error(400,"INVALID_BODY");
      const input=parsed.data, store=deps.delegation.connections, now=Date.now();
      if(input.action==="create"){
        const scopes=new Set(PILOT_SCOPE_OPTIONS.map(s=>s.id as string));
        if(input.scopes.some(s=>!scopes.has(s)))return error(400,"INVALID_SCOPE");
        // A connection with no reviewed, granted tool is not useful.
        if(!Object.entries(OPERATION_METADATA).some(([n,m])=>m.risk!=="approval"&&deps.reviewedTools.includes(n)&&m.scopes.every(s=>input.scopes.includes(s))))return error(409,"NO_REVIEWED_TOOLS");
        const issued=await provisionPilotConnection(store,employee,{provider:input.provider,label:input.label,scopes:input.scopes,expiresAt:now+input.days*86400000},now);
        return jsonResponse(201,{connectionId:issued.connection.id,token:issued.token});
      }
      const connection=await store.findByConnectionId(input.connectionId);
      if(!connection||connection.employeeId!==employee.userId) return error(404,"CONNECTION_NOT_FOUND");
      if(input.action==="authorize"){
        return await authorizeShortDelegation(deps.delegation,request,connection.id)?jsonResponse(200,{ok:true}):error(409,"AUTHORIZATION_FAILED");
      }
      if(input.action==="rotate"){
        if(connection.expiresAt<=now)return error(409,"CONNECTION_EXPIRED");
        const issued=await rotatePilotCredential(store,employee,connection.id,Math.min(connection.expiresAt,now+30*86400000),now);
        return jsonResponse(200,issued);
      }
      return await revokePilotConnection(store,employee,connection.id,now)?jsonResponse(200,{ok:true}):error(409,"REVOCATION_FAILED");
    } catch {return error(503,"AGENT_CENTER_UNAVAILABLE");}
  };
}
