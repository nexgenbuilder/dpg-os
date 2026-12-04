import {createDurableRuntime} from "./durable-runtime.server";
import {createOAuthCodeStore} from "./oauth-code-store.server";
import type {OAuthClient} from "./oauth-policy";
import type {MetadataDatabase} from "./persistence.server";
/** Staging composition, deliberately not route-registered. The future consent
 * UI must verify the exact request and human session before approve(). */
export function createDurableOAuthExchange(input:Parameters<typeof createDurableRuntime>[0]&{clients:readonly OAuthClient[];resource:string}){
 return createOAuthCodeStore(input.db,{clients:input.clients,resource:input.resource,issue:async(tx,employeeId,clientId)=>{
  const scoped:MetadataDatabase={query:(statement,parameters)=>tx.query(statement,parameters),transaction:run=>run(tx)};
  return createDurableRuntime({...input,db:scoped}).createConnection(employeeId,"other",("OAuth: "+clientId).slice(0,100));
 }});
}
