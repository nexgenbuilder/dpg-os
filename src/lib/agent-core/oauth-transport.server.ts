import {jsonResponse} from "./transport-utils";
import type {OAuthClient} from "./oauth-policy";
import type {OAuthIssued} from "./oauth-code-store.server";
import {OAUTH_RESOURCE_PATH,OAUTH_SERVER_METADATA_PATH,OAUTH_RESOURCE_METADATA_PATH,OAUTH_TOKEN_PATH,OAUTH_BROWSER_PATHS} from "./oauth-transport-contract";
type Pair=Pick<OAuthIssued,"accessToken"|"refreshToken"|"expiresAt">;
type Deps={origin:string;clients:readonly OAuthClient[];allowRequest:(request:Request)=>Promise<boolean>;exchange:(params:URLSearchParams)=>Promise<Pair|null>;refresh:(token:string,client:OAuthClient,resource:string)=>Promise<Pair|null>;consent:(request:Request)=>Promise<Response>;mcp:(request:Request)=>Promise<Response>};
const error=(status:number,code:string)=>jsonResponse(status,{error:code});
const exact=(params:URLSearchParams,keys:string[])=>[...params.keys()].length===keys.length&&keys.every(k=>params.getAll(k).length===1);
async function readForm(request:Request){
 if(!request.body)throw Error("Missing form");
 const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let value="",size=0;
 try{for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>16384)throw Error("Oversized form");value+=decoder.decode(chunk.value,{stream:true});}value+=decoder.decode();if(/%(?![0-9a-fA-F]{2})/.test(value))throw Error("Malformed form");return new URLSearchParams(value);}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
/** Registered-public-client authorization-code/refresh profile; no dynamic
 * registration, confidential clients or provider-specific compatibility implied. */
export function createOAuthTransport(deps:Deps){
 if(new URL(deps.origin).origin!==deps.origin||!deps.origin.startsWith("https://"))throw Error("Invalid issuer");
 const resource=deps.origin+OAUTH_RESOURCE_PATH;
 const challenge='Bearer resource_metadata="'+deps.origin+OAUTH_RESOURCE_METADATA_PATH+'", scope="work.read"';
 return async(request:Request):Promise<Response>=>{
  try{
   const url=new URL(request.url);
   if(url.origin!==deps.origin)return error(400,"invalid_request");
   const path=url.pathname;
   if(path===OAUTH_RESOURCE_PATH){
    const response=await deps.mcp(request);
    if(response.status!==401)return response;
    const headers=new Headers(response.headers);headers.set("www-authenticate",challenge);headers.set("cache-control","no-store");
    return new Response(response.body,{status:401,headers});
   }
   if(OAUTH_BROWSER_PATHS.some(p=>p===path))return deps.consent(request);
   if(!await deps.allowRequest(request))return error(429,"temporarily_unavailable");
   if(path===OAUTH_SERVER_METADATA_PATH||path===OAUTH_RESOURCE_METADATA_PATH){
    if(request.method!=="GET"||url.search)return error(400,"invalid_request");
    return path===OAUTH_SERVER_METADATA_PATH?jsonResponse(200,{
     issuer:deps.origin,authorization_endpoint:deps.origin+OAUTH_BROWSER_PATHS[0],token_endpoint:deps.origin+OAUTH_TOKEN_PATH,
     response_types_supported:["code"],grant_types_supported:["authorization_code","refresh_token"],
     code_challenge_methods_supported:["S256"],token_endpoint_auth_methods_supported:["none"],scopes_supported:["work.read"]
    }):jsonResponse(200,{resource,authorization_servers:[deps.origin],bearer_methods_supported:["header"],scopes_supported:["work.read"]});
   }
   if(path!==OAUTH_TOKEN_PATH)return error(404,"invalid_request");
   if(request.method!=="POST"||url.search||request.headers.has("authorization")||request.headers.get("origin")!==null&&request.headers.get("origin")!==deps.origin)return error(400,"invalid_request");
   if(request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/x-www-form-urlencoded")return error(400,"invalid_request");
   let params:URLSearchParams;try{params=await readForm(request);}catch{return error(400,"invalid_request");}
   const grant=params.get("grant_type");
   const fields=grant==="authorization_code"?["grant_type","code","client_id","redirect_uri","resource","code_verifier"]:grant==="refresh_token"?["grant_type","refresh_token","client_id","resource"]:null;
   if(!fields)return error(400,"unsupported_grant_type");
   if(!exact(params,fields)||params.get("resource")!==resource)return error(400,"invalid_request");
   const client=deps.clients.find(c=>c.id===params.get("client_id"));
   if(!client)return error(400,"invalid_client");
   if(grant==="authorization_code"&&!client.redirectUris.includes(params.get("redirect_uri")??""))return error(400,"invalid_grant");
   const pair=grant==="authorization_code"?await deps.exchange(params):await deps.refresh(params.get("refresh_token")!,client,resource);
   if(!pair)return error(400,"invalid_grant");
   const expires=Math.floor((pair.expiresAt-Date.now())/1000);
   if(expires<=0)return error(503,"temporarily_unavailable");
   return jsonResponse(200,{access_token:pair.accessToken,refresh_token:pair.refreshToken,token_type:"Bearer",expires_in:expires,scope:"work.read"});
  }catch{return error(503,"temporarily_unavailable");}
 };
}
