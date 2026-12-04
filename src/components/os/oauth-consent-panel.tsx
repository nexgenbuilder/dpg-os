import {validateOAuthCallback} from "@/lib/agent-core/oauth-browser-navigation";
import {useState,useEffect} from "react";
import {supabase} from "@/integrations/supabase/client";
import {PilotMfa} from "./agent-pilot-checks";
import {OsCard,OsPageHeader,OsSectionTitle} from "./os-ui";
type Review={clientId:string;redirectUri:string;resource:string;scope:"work.read"};
const path="/api/agent/oauth/consent";
async function call(requestId:string,action:"review"|"approve"|"deny"){
 const {data,error}=await supabase.auth.getSession();
 if(error||!data.session)throw Error("Sign in with your DPG employee account.");
 const response=await fetch(path,{method:"POST",cache:"no-store",redirect:"error",credentials:"same-origin",headers:{authorization:"Bearer "+data.session.access_token,"content-type":"application/json"},body:JSON.stringify({requestId,action})});
 if(!response.ok)throw Error(response.status===403?"Verify your authenticator and confirm you are using the original browser.":"Authorization unavailable or expired. Restart from your assistant.");
 return await response.json();
}
/** Consent UI; the backend remains gated until authorization acceptance. */
export function OAuthConsentPanel({requestId}:{requestId:string}){
 const [review,setReview]=useState<Review|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false);
 async function load(){
  setBusy(true);setMessage("");setReview(null);setConfirmed(false);
  try{const info=await call(requestId,"review");if(info.scope!=="work.read")throw Error("Unsupported permission");setReview(info);}
  catch(e){setMessage(e instanceof Error?e.message:"Authorization unavailable.");}
  finally{setBusy(false);}
 }
 useEffect(()=>{void load();},[requestId]);
 async function decide(action:"approve"|"deny"){
  if(!review||busy||(action==="approve"&&!confirmed))return;
  setBusy(true);setMessage("");
  try{
   const result=await call(requestId,action);
   const target=validateOAuthCallback(result.redirectTo,review.redirectUri,action);
   if(!target)throw Error("Invalid callback.");
   window.location.replace(target);
  }catch(e){setMessage(e instanceof Error?e.message:"Authorization failed.");setBusy(false);}
 }
 return <div className="mx-auto max-w-xl space-y-5"><OsPageHeader eyebrow="DPG OS / External assistants" title="Authorize an AI assistant" subtitle="Review the exact connection request before granting ongoing access."/>
  <OsCard><OsSectionTitle>Connection request</OsSectionTitle>
   {review?<div className="space-y-3 text-sm"><p><strong>Registered client:</strong> {review.clientId}</p><p className="break-all"><strong>Return to:</strong> {review.redirectUri}</p><p className="break-all"><strong>DPG resource:</strong> {review.resource}</p><p className="rounded-lg border p-3"><strong>Personal assigned-work summaries</strong><br/>Read your own open and in-progress assignments. No business writes or other employees' private task summaries.</p><p className="text-muted-foreground">Authorization is renewable until revoked or invalidated. Manage or disconnect the assistant in Agent Center.</p><label className="flex gap-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I approve ongoing access to this specific permission for this registered client.</label><div className="flex gap-2"><button className="rounded-lg border px-4 py-2" disabled={busy} onClick={()=>void decide("deny")}>Deny</button><button className="rounded-lg bg-accent px-4 py-2 text-accent-foreground disabled:opacity-40" disabled={busy||!confirmed} onClick={()=>void decide("approve")}>Authorize</button></div></div>:<p className="text-sm text-muted-foreground">{busy?"Checking request…":"Request not ready. Restart from your assistant if it expired."}</p>}
   {message&&<p role="status" className="mt-3 text-sm">{message}</p>}
   <p className="mt-3 text-xs text-muted-foreground">If your sign-in is no longer fresh, sign out and restart the connection from your assistant. An authorization request cannot be transferred to another employee session.</p>
  </OsCard><PilotMfa onVerified={()=>void load()}/></div>;
}
