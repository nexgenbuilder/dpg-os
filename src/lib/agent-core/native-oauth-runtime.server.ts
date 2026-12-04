import {createDurableRuntime} from "./durable-runtime.server";
import {createDurableOAuthExchange} from "./durable-oauth.server";
import {createDurableOAuthConsent} from "./durable-oauth-consent.server";
import {createDurableMcpHandler} from "./durable-mcp.server";
import {createDurableWorkBridge} from "./durable-work-bridge.server";
import {createOAuthTransport} from "./oauth-transport.server";
import {OAUTH_RESOURCE_PATH} from "./oauth-transport-contract";
import type {OAuthClient} from "./oauth-policy";
export function createNativeOAuthRuntime(input:Parameters<typeof createDurableRuntime>[0]&{origin:string;clients:readonly OAuthClient[]}){
 const resource=input.origin+OAUTH_RESOURCE_PATH;
 const durable=createDurableRuntime(input);
 const options={...input,resource};
 const exchange=createDurableOAuthExchange(options);
 const consent=createDurableOAuthConsent(options);
 // The currently registered exact redirect must still be enabled, not just
 // present in a historical code record. The server pins the resource URI.
 const authenticate=async(token:unknown)=>{
  const grant=await durable.keys.authenticate(token,resource);
  if(!grant)return null;
  const rows=await input.db.query<{client_id:string;redirect_uri:string}>(`select client_id,redirect_uri from dpg_agent_private.oauth_authorization_codes
   where connection_id=$1::uuid and resource=$2 and consumed_at is not null`,[grant.connectionId,resource]);
  const binding=rows[0];
  return binding&&input.clients.some(c=>c.id===binding.client_id&&c.redirectUris.includes(binding.redirect_uri))?grant:null;
 };
 const readWork=createDurableWorkBridge(input.db,{authenticate},durable.reviewed,resource);
 const mcp=createDurableMcpHandler({...durable.transport,authenticate,readWork,refresh:async()=>null},OAUTH_RESOURCE_PATH);
 return createOAuthTransport({origin:input.origin,clients:input.clients,allowRequest:input.allowRequest,consent,mcp,
  exchange:exchange.exchange,refresh:(token,client,resource)=>durable.keys.refresh(token,{clientId:client.id,resource,redirectUris:client.redirectUris})});
}
