import {boundedBody,jsonResponse} from "./transport-utils";
import {validPendingId,OAUTH_PENDING_TTL_SECONDS,type createPendingAuthorizationStore,type HumanAuthorizationIdentity} from "./oauth-pending.server";
export const OAUTH_AUTHORIZE_PATH="/api/agent/oauth/authorize";
export const OAUTH_CONSENT_PATH="/api/agent/oauth/consent";
const cookieName=(id:string)=>"__Host-dpg-oauth-"+id;
function browserSecret(request:Request,id:string){
 const entries=(request.headers.get("cookie")??"").split(";").map(p=>p.trim()).filter(p=>p.startsWith(cookieName(id)+"="));
 return entries.length===1?entries[0]!.slice(cookieName(id).length+1):"";
}
const cookie=(id:string,secret:string,age:number)=>cookieName(id)+"="+secret+"; Path=/; Max-Age="+age+"; Secure; HttpOnly; SameSite=Lax";
const secureHeaders={"cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","x-frame-options":"DENY","content-security-policy":"frame-ancestors 'none'"};
const fail=(status:number,code:string)=>jsonResponse(status,{error:{code}});
type Dependencies={origin:string;store:ReturnType<typeof createPendingAuthorizationStore>;allowRequest:(request:Request)=>Promise<boolean>;authenticateHuman:(request:Request,requireMfa:boolean)=>Promise<HumanAuthorizationIdentity|null>};
/** Unregistered browser handlers. Only an independently verified human session
 * may review or decide. Register after full OAuth resource/token acceptance. */
export function createOAuthConsentHandler(deps:Dependencies){
 return async(request:Request)=>{
  try{
   const url=new URL(request.url);
   if(url.origin!==deps.origin)return fail(403,"FORBIDDEN_ORIGIN");
   if(!await deps.allowRequest(request))return fail(429,"RATE_LIMITED");
   if(url.pathname===OAUTH_AUTHORIZE_PATH&&request.method==="GET"){
    if(url.search.length>8192)return fail(400,"INVALID_REQUEST");
    const pending=await deps.store.begin(url.searchParams);
    if(!pending)return fail(400,"INVALID_REQUEST");
    return new Response(null,{status:303,headers:{...secureHeaders,location:"/os/agents?oauth_request="+pending.id,"set-cookie":cookie(pending.id,pending.browserSecret,OAUTH_PENDING_TTL_SECONDS)}});
   }
   if(url.pathname!==OAUTH_CONSENT_PATH||request.method!=="POST")return fail(404,"NOT_FOUND");
   if(request.headers.get("origin")!==deps.origin)return fail(403,"FORBIDDEN_ORIGIN");
   if(request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/json")return fail(415,"JSON_REQUIRED");
   let body:unknown;try{body=await boundedBody(request);}catch{return fail(400,"INVALID_BODY");}
   if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==2||!("requestId" in body)||!("action" in body)||!validPendingId(body.requestId)||(body.action!=="review"&&body.action!=="approve"&&body.action!=="deny"))return fail(400,"INVALID_BODY");
   const secret=browserSecret(request,body.requestId);
   if(!/^[A-Za-z0-9_-]{43}$/.test(secret))return fail(403,"BROWSER_BINDING_REQUIRED");
   const human=await deps.authenticateHuman(request,body.action!=="review");
   if(!human)return fail(403,"HUMAN_CONFIRMATION_REQUIRED");
   if(body.action==="review"){
    const review=await deps.store.review(body.requestId,secret,human);
    return review?jsonResponse(200,review):fail(409,"REQUEST_UNAVAILABLE");
   }
   const decision=await deps.store.decide(body.requestId,secret,human,body.action==="approve"?"approved":"denied");
   if(!decision)return fail(409,"REQUEST_UNAVAILABLE");
   return new Response(JSON.stringify(decision),{status:200,headers:{...secureHeaders,"content-type":"application/json; charset=utf-8","set-cookie":cookie(body.requestId,"",0)}});
  }catch{return fail(503,"AUTHORIZATION_UNAVAILABLE");}
 };
}
