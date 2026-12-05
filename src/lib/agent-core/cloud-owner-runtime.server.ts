import type { AgentConnection, ConnectionRecord, ConnectionStore, EmployeeLookup } from "./connections.server";
import { createDelegatedEmployeeContext, type DelegationStore } from "./delegation.server";
import type { AuditSink } from "./executor.server";
import type { AgentCenterSnapshot } from "./agent-center-contract";
import { createAgentCenterHandler } from "./agent-center.server";
import { listPilotTools, runPilotTool, type AgentSessionDependencies } from "./agent-session.server";
import { createMcpHandler } from "./mcp-http.server";
import { createOperatorHandler } from "./operator-http.server";
import { createHumanMutationVerifier } from "./platform-session.server";
import { jsonResponse, MetadataBridgeError } from "./transport-utils";

export type OwnerBridgeOperation =
  | "health" | "owner" | "session" | "snapshot" | "credential" | "connection"
  | "is_durable" | "create" | "revoke" | "rotate" | "delegation_save"
  | "delegation_get" | "budget" | "audit" | "contact";

export type OwnerBridge = <T>(operation: OwnerBridgeOperation, args?: Record<string, unknown>) => Promise<T>;

/** Only the built-in server credential may invoke the fixed metadata RPC.
 * This is not a general service-role database client. Business reads continue
 * through readAssistantContext and the owner's own delegated RLS session. */
export function createOwnerBridge(input: {
  apiUrl: string; serviceKey: string; ownerId: string; fetcher?: typeof fetch;
}): OwnerBridge {
  const api = new URL(input.apiUrl);
  if (api.protocol !== "https:" || api.origin !== input.apiUrl || api.username || api.password ||
      !/^c--[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-prod\.lovable\.cloud$/.test(api.hostname))
    throw new Error("Invalid cloud bridge configuration.");
  if (!input.serviceKey.startsWith("sb_secret_")) {
    let role:unknown;
    try {
      const claims=JSON.parse(Buffer.from(input.serviceKey.split(".")[1]??"","base64url").toString("utf8"));
      role=claims.role;
    } catch {}
    if(role!=="service_role")throw new Error("Cloud bridge requires the built-in server credential.");
  }
  const endpoint = api.origin + "/rest/v1/rpc/dpg_owner_agent_bridge";
  const headers = { apikey: input.serviceKey, "content-type": "application/json",
    "cache-control":"no-store", "pragma":"no-cache",
    ...(!input.serviceKey.startsWith("sb_secret_") ? { authorization: "Bearer " + input.serviceKey } : {}) };
  // Use the host's fetch with its correct receiver, like the generated client.
  // Worker compatibility dates differ: avoid cache and redirect:error options.
  const send:typeof fetch=input.fetcher??((resource,init)=>globalThis.fetch(resource,init));
  return async <T>(operation: OwnerBridgeOperation, args: Record<string, unknown> = {}): Promise<T> => {
    let response:Response;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    try {
      response=await send(endpoint,{
        method:"POST",headers,redirect:"manual",signal:controller.signal,
        body:JSON.stringify({p_owner:input.ownerId,p_operation:operation,p_args:args}),
      });
    } catch(failure) {
      // Only fixed categories are logged, never URLs, headers or error bodies.
      const message=failure instanceof Error?failure.message:"";
      const reason=controller.signal.aborted?"timeout":
        /illegal invocation/i.test(message)?"receiver":
        /not implemented|unsupported.*(?:cache|redirect|signal)|compatibility flag/i.test(message)?"request_options":
        "transport";
      console.warn("[DPG owner bridge] HTTPS failure:",reason);
      throw new MetadataBridgeError("AGENT_METADATA_NETWORK");
    } finally {clearTimeout(timeout);}
    // Do not follow any redirect, even to a same-origin URL, with service auth.
    if(response.type==="opaqueredirect"||(response.status>=300&&response.status<400))
      throw new MetadataBridgeError("AGENT_METADATA_BACKEND");
    if(!response.ok){
      // Inspect only recognized error categories, never expose upstream text.
      let code:unknown;
      try{const data=await response.json();code=data?.code;}catch{}
      if(response.status===401||response.status===403||code==="42501")
        throw new MetadataBridgeError("AGENT_METADATA_AUTH");
      if(response.status===404||code==="PGRST202"||code==="42883")
        throw new MetadataBridgeError("AGENT_METADATA_SCHEMA");
      throw new MetadataBridgeError("AGENT_METADATA_BACKEND");
    }
    let data:unknown;
    try{data=await response.json();}catch{throw new MetadataBridgeError("AGENT_METADATA_RESPONSE");}
    if(["health","owner","session","is_durable","create","revoke","rotate","delegation_save","budget","audit","contact"].includes(operation)&&typeof data!=="boolean")
      throw new MetadataBridgeError("AGENT_METADATA_RESPONSE");
    if(operation==="snapshot"&&(!data||typeof data!=="object"||!("connections" in data)||!Array.isArray(data.connections)||!("activity" in data)||!Array.isArray(data.activity)))
      throw new MetadataBridgeError("AGENT_METADATA_RESPONSE");
    return data as T;
  };
}

export function createCloudOwnerStores(bridge: OwnerBridge, ownerId: string) {
  const owned = (employeeId: string) => employeeId === ownerId;
  const date = (ms: number) => new Date(ms).toISOString();
  const connections: ConnectionStore = {
    async create({connection:c,credential:k}) {
      if (!owned(c.employeeId) || c.status !== "active" || c.revision !== 1 ||
          k.connectionId !== c.id || k.expiresAt !== c.expiresAt || k.revokedAt !== null)
        throw new Error("Invalid owner connection.");
      if (await bridge<boolean>("create", {connectionId:c.id,provider:c.provider,label:c.label,
        scopes:c.scopes,expiresAt:date(c.expiresAt),credentialId:k.id,digest:k.digest}) !== true)
        throw new Error("Owner connection was not created.");
    },
    findByCredentialId: id => bridge<ConnectionRecord|null>("credential", {id}),
    findByConnectionId: connectionId => bridge<AgentConnection|null>("connection",{connectionId}),
    async revoke(connectionId,employeeId,revision,_now) {
      return owned(employeeId) && await bridge<boolean>("revoke",{connectionId,revision}) === true;
    },
    async rotate(connectionId,employeeId,revision,k,now) {
      return owned(employeeId) && k.connectionId === connectionId && k.revokedAt === null &&
        k.expiresAt > now && await bridge<boolean>("rotate",{connectionId,revision,
          credentialId:k.id,digest:k.digest,expiresAt:date(k.expiresAt)}) === true;
    },
  };
  const delegations: DelegationStore = {
    async save(record,revision) {
      return owned(record.employeeId) && await bridge<boolean>("delegation_save", {
        connectionId:record.connectionId,sessionId:record.sessionId,ciphertext:record.ciphertext,
        expiresAt:date(record.expiresAt),revision,
      }) === true;
    },
    async find(connectionId,employeeId) {
      if (!owned(employeeId)) return null;
      return bridge<Awaited<ReturnType<DelegationStore["find"]>>>("delegation_get",{connectionId});
    },
  };
  const employeeLookup: EmployeeLookup = async employeeId =>
    owned(employeeId) && await bridge<boolean>("owner") === true ?
      {userId:ownerId,roles:["owner_admin"],active:true} : null;
  const isSessionActive = async (employeeId:string,sessionId:string) =>
    owned(employeeId) && await bridge<boolean>("session",{sessionId}) === true;
  const audit: AuditSink = async event => {
    if (!owned(event.employeeId) || await bridge<boolean>("audit", {
      executionId:event.executionId,connectionId:event.connectionId,operation:event.operation,phase:event.phase,
    }) !== true) throw new Error("Owner audit event was not accepted.");
  };
  const reserveRequest = async (connectionId:string,employeeId:string) =>
    owned(employeeId) && await bridge<boolean>("budget",{connectionId}) === true;
  const recordContact = async (connectionId:string,employeeId:string,revision:number) => {
    if (!owned(employeeId) || await bridge<boolean>("contact",{connectionId,revision}) !== true)
      throw new Error("Owner contact was not accepted.");
  };
  const reader = async (employeeId:string) => {
    if (!owned(employeeId)) throw new Error("Invalid owner.");
    return bridge<Pick<AgentCenterSnapshot,"connections"|"activity">>("snapshot");
  };
  const isDurableConnection = async (connectionId:string,employeeId:string) =>
    owned(employeeId) && await bridge<boolean>("is_durable",{connectionId}) === true;
  return {connections,delegations,employeeLookup,isSessionActive,audit,reserveRequest,recordContact,reader,isDurableConnection};
}

// Explicitly pin the managed preview to this company's verified backend.
const DPG_CLOUD_API="https://c--09d87aa4-5279-4383-a5dd-b13dbe17f622-prod.lovable.cloud";
const DPG_PRODUCTION_ORIGIN="https://dpgoutdoorliving.com";
const DPG_PREVIEW_ORIGIN="https://id-preview--6f174d28-fe1f-4acb-9b6f-013c8c4e5f80.lovable.app";
export function cloudOwnerOrigins(apiUrl:string,origin:string) {
  return apiUrl===DPG_CLOUD_API&&origin===DPG_PRODUCTION_ORIGIN
    ? [origin,DPG_PREVIEW_ORIGIN] : [origin];
}
export function permitsCloudOwnerOrigin(request:Request,allowedOrigins:readonly string[]) {
  const target=new URL(request.url).origin;
  const origin=request.headers.get("origin");
  return allowedOrigins.includes(target)&&(origin===null||origin===target);
}
let minute=-1,requests=0;
/** Cloud pilot is deliberately owner-only and short-lived. Employee enrollment,
 * durable credentials, OAuth and approved actions require their own reviewed
 * bridge implementation. Never route them through an unrestricted SQL proxy. */
export function createCloudOwnerPilotRuntime(input:{
  apiUrl:string; serviceKey:string; ownerId:string; origin:string; encryptionKey:string;
  reviewedTools:readonly string[];
}) {
  const bridge=createOwnerBridge(input);
  const stores=createCloudOwnerStores(bridge,input.ownerId);
  const allowedOrigins=cloudOwnerOrigins(input.apiUrl,input.origin);
  const productionOrigins=[input.origin];
  // Origin validation is distinct from throttling: never report it as 429.
  // Only setup and credential discovery are accessible on the pinned preview.
  const guard=(handler:(request:Request)=>Promise<Response>,origins:readonly string[]) =>
    async(request:Request)=>permitsCloudOwnerOrigin(request,origins)
      ? handler(request) : jsonResponse(403,{error:{code:"FORBIDDEN_ORIGIN"}});
  const allowRequest=async(_request:Request)=>{
    const current=Math.floor(Date.now()/60000);
    if(current!==minute){minute=current;requests=0;}
    return ++requests<=120;
  };
  const delegation={connections:stores.connections,delegations:stores.delegations,
    encryptionKey:input.encryptionKey,isSessionActive:stores.isSessionActive,teamMode:false};
  const sessions:AgentSessionDependencies={store:stores.connections,employeeLookup:stores.employeeLookup,
    employeeContext:createDelegatedEmployeeContext(delegation),audit:stores.audit,
    reserveRequest:stores.reserveRequest,recordContact:stores.recordContact,
    reviewedTools:input.reviewedTools,teamMode:false,taskActionsEnabled:false};
  return {
    center:guard(createAgentCenterHandler({delegation,reader:stores.reader,employeeLookup:stores.employeeLookup,
      allowedOrigins,reviewedTools:input.reviewedTools,teamMode:false,taskActionsEnabled:false,
      isDurableConnection:stores.isDurableConnection,allowRequest,
      verifyHumanMutation:createHumanMutationVerifier(stores.employeeLookup,stores.isSessionActive,false)}),allowedOrigins),
    operator:async(request:Request)=>guard(createOperatorHandler({sessions,allowRequest}),
      new URL(request.url).pathname==="/api/agent/v1/tools"?allowedOrigins:productionOrigins)(request),
    mcp:guard(createMcpHandler({allowedOrigins:productionOrigins,allowRequest,list:token=>listPilotTools(sessions,token),
      call:(token,name,args)=>runPilotTool(sessions,token,name,args)}),productionOrigins),
  };
}
