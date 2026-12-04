import {createHash,timingSafeEqual,randomBytes} from "node:crypto";
export type OAuthClient={id:string;redirectUris:readonly string[]};
export type OAuthRequest={clientId:string;redirectUri:string;resource:string;state:string;challenge:string;scope:"work.read"};
const verifierPattern=/^[A-Za-z0-9._~-]{43,128}$/;
const challengePattern=/^[A-Za-z0-9_-]{43}$/;
const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function safeHttps(value:string){try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.hash;}catch{return false;}}
function exactParams(params:URLSearchParams,keys:readonly string[]){return [...params.keys()].length===keys.length&&keys.every(key=>params.getAll(key).length===1);}
/** Initial registered-public-client profile. No wildcard redirects, implicit
 * grants, dynamic registration, or arbitrary metadata fetching. */
export function validateAuthorizationRequest(params:URLSearchParams,clients:readonly OAuthClient[],resource:string):OAuthRequest|null{
 const fields=["client_id","redirect_uri","resource","state","code_challenge","code_challenge_method","response_type","scope"];
 if(!exactParams(params,fields)||!safeHttps(resource)||params.get("resource")!==resource||params.get("response_type")!=="code"||params.get("code_challenge_method")!=="S256"||params.get("scope")!=="work.read")return null;
 const clientId=params.get("client_id")!,redirectUri=params.get("redirect_uri")!,state=params.get("state")!,challenge=params.get("code_challenge")!;
 const matching=clients.filter(c=>c.id===clientId);
 if(matching.length!==1||!safeHttps(redirectUri)||!matching[0]!.redirectUris.includes(redirectUri)||!state||state.length>1024||!challengePattern.test(challenge))return null;
 const redirect=new URL(redirectUri);
 if(["code","state","error","error_description","iss"].some(k=>redirect.searchParams.has(k)))return null;
 return {clientId,redirectUri,resource,state,challenge,scope:"work.read"};
}
export type CodeRecord=Omit<OAuthRequest,"state">&{digest:string;employeeId:string;expiresAt:number;consumedAt:number|null};
/** Call only after verified human consent. Storage must commit digest, never
 * plaintext code. Code redemption must be atomic with credential issuance. */
export function createAuthorizationCode(request:OAuthRequest,employeeId:string,now:number){
 if(!employeeId||!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(now+120000))throw Error("Invalid authorization context");
 const code=randomBytes(32).toString("base64url");
 const {state,...binding}=request;
 const record:CodeRecord={...binding,digest:digest(code),employeeId,expiresAt:now+120000,consumedAt:null};
 return {code,record};
}
/** A pure precondition, not a consume operation. A trusted transaction must
 * recheck expiry, consume exactly once, recheck employee access, and issue a
 * client/resource-bound credential family. */
export function matchesAuthorizationCode(record:CodeRecord,params:URLSearchParams,now:number){
 const fields=["grant_type","code","client_id","redirect_uri","resource","code_verifier"];
 if(!exactParams(params,fields)||params.get("grant_type")!=="authorization_code"||record.consumedAt!==null||!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(record.expiresAt)||record.expiresAt<=now||record.expiresAt-now>120000)return false;
 const code=params.get("code")!,verifier=params.get("code_verifier")!;
 return challengePattern.test(code)&&verifierPattern.test(verifier)&&params.get("client_id")===record.clientId&&params.get("redirect_uri")===record.redirectUri&&params.get("resource")===record.resource&&equal(digest(code),record.digest)&&equal(createHash("sha256").update(verifier,"ascii").digest("base64url"),record.challenge);
}
