/** Browser-safe helpers: never accept a caller-supplied return destination. */
const pendingIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function parseOAuthSearch(search:unknown):{oauth_request?:string}{
 if(!search||typeof search!=="object"||!("oauth_request" in search)||typeof search.oauth_request!=="string"||!pendingIdPattern.test(search.oauth_request))return {};
 return {oauth_request:search.oauth_request};
}
export function pendingOAuthSignInSearch(pathname:string,search:unknown){
 return pathname==="/os/agents"?parseOAuthSearch(search):{};
}
export function validateOAuthCallback(value:unknown,registeredRedirect:string,decision:"approve"|"deny"):string|null{
 if(typeof value!=="string"||value.length>8192)return null;
 try{
  const target=new URL(value),expected=new URL(registeredRedirect);
  if(target.protocol!=="https:"||expected.protocol!=="https:"||target.origin!==expected.origin||target.pathname!==expected.pathname||target.username||target.password||target.hash||expected.username||expected.password||expected.hash)return null;
  const reserved=["code","state","error","error_description","iss"];
  if(reserved.some(k=>expected.searchParams.has(k)))return null;
  const allowed=new Set([...expected.searchParams.keys(),"state",decision==="approve"?"code":"error"]);
  if([...target.searchParams.keys()].some(k=>!allowed.has(k)))return null;
  for(const key of new Set(expected.searchParams.keys())){
   const actual=target.searchParams.getAll(key),original=expected.searchParams.getAll(key);
   if(actual.length!==original.length||actual.some((v,i)=>v!==original[i]))return null;
  }
  const state=target.searchParams.getAll("state");
  if(state.length!==1||!state[0]||state[0].length>1024)return null;
  const response=target.searchParams.getAll(decision==="approve"?"code":"error");
  if(response.length!==1||!(decision==="approve"?/^[A-Za-z0-9_-]{43}$/.test(response[0]!):response[0]==="access_denied"))return null;
  return target.href;
 }catch{return null;}
}
