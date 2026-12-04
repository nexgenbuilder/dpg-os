import type {OAuthClient} from "./oauth-policy";
/** Operator-maintained, pre-registered public clients only. Never fetch client
 * metadata or accept self-registered redirect URLs in this initial profile. */
export function parseOAuthClients(raw:string):OAuthClient[]{
 const v:unknown=JSON.parse(raw);
 if(!Array.isArray(v)||v.length<1||v.length>50)throw Error("Invalid OAuth registration");
 const seen=new Set<string>();
 return v.map((c:unknown)=>{
  if(!c||typeof c!=="object"||Array.isArray(c)||!("id" in c)||typeof c.id!=="string"||!c.id.trim()||c.id.length>512||seen.has(c.id)||!("redirectUris" in c)||!Array.isArray(c.redirectUris)||c.redirectUris.length<1||c.redirectUris.length>20||Object.keys(c).some(k=>k!=="id"&&k!=="redirectUris"))throw Error("Invalid OAuth client");
  const urls=c.redirectUris.map((value:unknown)=>{
   if(typeof value!=="string"||value.length>2048)throw Error("Invalid OAuth redirect");
   const u=new URL(value);
   if(u.protocol!=="https:"||u.username||u.password||u.hash||["code","state","error","error_description","iss"].some(k=>u.searchParams.has(k)))throw Error("Invalid OAuth redirect");
   return value;
  });
  if(new Set(urls).size!==urls.length)throw Error("Duplicate OAuth redirect");
  seen.add(c.id);
  return {id:c.id,redirectUris:urls};
 });
}
