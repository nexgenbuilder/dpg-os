import {boundedBody,jsonResponse} from "./transport-utils";
import {DURABLE_OPERATOR_PATHS,DURABLE_WORK_TOOL} from "./durable-operator-contract";
import type {DurableAccessLease} from "./durable-authorization";
type Issued={accessToken:string;refreshToken:string;expiresAt:number;generation:number;lease:DurableAccessLease};
export type DurableOperatorDependencies={
 allowRequest:(request:Request)=>Promise<boolean>;
 allowedOrigins:readonly string[];
 authenticate:(token:unknown)=>Promise<DurableAccessLease|null>;
 refresh:(token:unknown)=>Promise<Issued|null>;
 readWork:(token:unknown,input:unknown)=>Promise<object|null>;
 reserveRequest:(connectionId:string,employeeId:string,revision:number)=>Promise<boolean>;
 recordContact:(connectionId:string,employeeId:string,revision:number)=>Promise<void>;
 reviewedTools:readonly string[];
};
const fail=(status:number,code:string)=>jsonResponse(status,{error:{code}});
const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const tokenPattern=/^dpg_(access|refresh)_v1\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[A-Za-z0-9_-]{43}$/;
/** Custom Operator exchange, not a standards-compliant OAuth endpoint.
 * Access and refresh credentials are never returned except on successful
 * issuance/rotation. No caller-supplied employee identity or scopes. */
export function createDurableOperatorHandler(deps:DurableOperatorDependencies){
 return async (request:Request):Promise<Response>=>{
  try{
   const origin=request.headers.get("origin");
   if(origin!==null&&!deps.allowedOrigins.includes(origin))return fail(403,"FORBIDDEN_ORIGIN");
   if(!await deps.allowRequest(request))return fail(429,"RATE_LIMITED");
   const path=new URL(request.url).pathname;
   const refresh=path===DURABLE_OPERATOR_PATHS.refresh,tools=path===DURABLE_OPERATOR_PATHS.tools,execute=path===DURABLE_OPERATOR_PATHS.execute;
   if(!refresh&&!tools&&!execute)return fail(404,"NOT_FOUND");
   if(request.method!==(tools?"GET":"POST"))return fail(405,"METHOD_NOT_ALLOWED");
   if(!deps.reviewedTools.includes(DURABLE_WORK_TOOL.name))return fail(503,"DURABLE_AUTHORIZATION_DISABLED");
   const auth=request.headers.get("authorization")??"";
   if(!auth.startsWith("Bearer ")||auth.length>117)return fail(401,"UNAUTHORIZED");
   const token=auth.slice(7);
   const parsed=tokenPattern.exec(token);
   if(!parsed||parsed[1]!== (refresh?"refresh":"access"))return fail(401,"UNAUTHORIZED");
   let body:unknown;
   if(!tools){
    if(request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/json")return fail(415,"UNSUPPORTED_MEDIA_TYPE");
    try{body=await boundedBody(request);}catch{return fail(400,"INVALID_BODY");}
    if(!isObject(body)||!exact(body,refresh?[]:["name","input"]))return fail(400,"INVALID_BODY");
   }
   if(refresh){
    const issued=await deps.refresh(token);
    return issued?jsonResponse(200,{tokenType:"Bearer",accessToken:issued.accessToken,refreshToken:issued.refreshToken,expiresAt:issued.expiresAt,generation:issued.generation}):fail(401,"CONNECTION_UNAVAILABLE");
   }
   const grant=await deps.authenticate(token);
   if(!grant||!grant.scopes.includes("work.read"))return fail(401,"CONNECTION_UNAVAILABLE");
   if(!await deps.reserveRequest(grant.connectionId,grant.employeeId,grant.securityRevision))return fail(429,"RATE_LIMITED");
   if(tools){
    await deps.recordContact(grant.connectionId,grant.employeeId,grant.securityRevision);
    const current=await deps.authenticate(token);
    if(!current||current.connectionId!==grant.connectionId||current.employeeId!==grant.employeeId||current.securityRevision!==grant.securityRevision||!current.scopes.includes("work.read"))return fail(401,"CONNECTION_UNAVAILABLE");
    return jsonResponse(200,{tools:[DURABLE_WORK_TOOL]});
   }
   if(!isObject(body)||typeof body["name"]!=="string")return fail(400,"INVALID_BODY");
   if(body["name"]!==DURABLE_WORK_TOOL["name"])return fail(403,"FORBIDDEN");
   if(!isObject(body["input"])||!exact(body["input"],[]))return fail(400,"INVALID_INPUT");
   const result=await deps.readWork(token,body["input"]);
   if(!result)return fail(401,"CONNECTION_UNAVAILABLE");
   await deps.recordContact(grant.connectionId,grant.employeeId,grant.securityRevision);
   const current=await deps.authenticate(token);
   if(!current||current.connectionId!==grant.connectionId||current.employeeId!==grant.employeeId||current.securityRevision!==grant.securityRevision||!current.scopes.includes("work.read"))return fail(401,"CONNECTION_UNAVAILABLE");
   return jsonResponse(200,result);
  }catch{return fail(503,"DURABLE_OPERATOR_UNAVAILABLE");}
 };
}
