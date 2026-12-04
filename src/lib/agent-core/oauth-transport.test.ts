import {describe,it,expect,vi} from "vitest";
import {createOAuthTransport} from "./oauth-transport.server";
import {parseOAuthClients} from "./oauth-client-config";
import {OAUTH_RESOURCE_PATH,OAUTH_SERVER_METADATA_PATH,OAUTH_RESOURCE_METADATA_PATH,OAUTH_TOKEN_PATH} from "./oauth-transport-contract";
const origin="https://dpg.invalid",resource=origin+OAUTH_RESOURCE_PATH,redirect="https://client.invalid/callback",clientId="fixture";
const client={id:clientId,redirectUris:[redirect]};
function fixture(){
 const pair={accessToken:"access-fixture",refreshToken:"refresh-fixture",expiresAt:Date.now()+300000};
 const deps={origin,clients:[client],allowRequest:vi.fn(async()=>true),exchange:vi.fn(async()=>pair),refresh:vi.fn(async()=>pair),consent:vi.fn(async()=>new Response(null,{status:303})),mcp:vi.fn(async()=>new Response(null,{status:401}))};
 const handle=createOAuthTransport(deps);
 const get=(path:string)=>handle(new Request(origin+path));
 const post=(params:URLSearchParams)=>handle(new Request(origin+OAUTH_TOKEN_PATH,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:params}));
 return {deps,get,post};
}
describe("OAuth transport",()=>{
 it("publishes exact issuer, resource, supported grants and challenge",async()=>{
  const f=fixture();
  expect(await (await f.get(OAUTH_SERVER_METADATA_PATH)).json()).toMatchObject({issuer:origin,token_endpoint:origin+OAUTH_TOKEN_PATH,code_challenge_methods_supported:["S256"],token_endpoint_auth_methods_supported:["none"]});
  expect(await (await f.get(OAUTH_RESOURCE_METADATA_PATH)).json()).toMatchObject({resource,authorization_servers:[origin]});
  const res=await f.get(OAUTH_RESOURCE_PATH);
  expect(res.status).toBe(401);
  expect(res.headers.get("www-authenticate")).toContain(origin+OAUTH_RESOURCE_METADATA_PATH);
 });
 it("exchanges and refreshes using standard token fields and no-store",async()=>{
  const f=fixture(),params=new URLSearchParams({grant_type:"authorization_code",code:"fixture-code",client_id:clientId,resource,redirect_uri:redirect,code_verifier:"fixture-verifier"});
  const first=await f.post(params);expect(first.status).toBe(200);expect(first.headers.get("cache-control")).toBe("no-store");
  expect(await first.json()).toMatchObject({access_token:"access-fixture",refresh_token:"refresh-fixture",token_type:"Bearer",scope:"work.read"});
  const next=await f.post(new URLSearchParams({grant_type:"refresh_token",refresh_token:"refresh-fixture",client_id:clientId,resource}));
  expect(next.status).toBe(200);expect(f.deps.refresh).toHaveBeenCalledWith("refresh-fixture",client,resource);
 });
 it("rejects other clients, redirects, audience and duplicate parameters before exchange",async()=>{
  const f=fixture();
  for(const overrides of [{client_id:"unknown"},{resource:resource+"/"},{redirect_uri:redirect+"/"}]){
   const p=new URLSearchParams({grant_type:"authorization_code",code:"fixture-code",client_id:clientId,resource,redirect_uri:redirect,code_verifier:"fixture-verifier",...overrides});
   expect((await f.post(p)).status).toBe(400);
  }
  const p=new URLSearchParams({grant_type:"refresh_token",refresh_token:"fixture",client_id:clientId,resource});p.append("resource",resource);
  expect((await f.post(p)).status).toBe(400);
  expect(f.deps.exchange).not.toHaveBeenCalled();expect(f.deps.refresh).not.toHaveBeenCalled();
 });
 it("requires a trusted explicit public-client registry",()=>{
  expect(parseOAuthClients(JSON.stringify([client]))).toEqual([client]);
  for(const invalid of [[],[client,client],[{id:clientId,redirectUris:["http://client.invalid"]}],[{id:clientId,redirectUris:[redirect+"?code=bad"]}]]){
   expect(()=>parseOAuthClients(JSON.stringify(invalid))).toThrow();
  }
 });
});
