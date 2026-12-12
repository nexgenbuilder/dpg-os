import { AgentCoach } from "./agent-coach";
import {StreamlinedAgentCenter} from "./streamlined-agent-center";
import {connectionState} from "@/lib/agent-core/agent-connection-state";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, KeyRound, ShieldCheck, Plug, Activity, ChevronRight } from "lucide-react";
import { ConnectionDiscoveryTest, PilotMfa } from "./agent-pilot-checks";
import { recognizedRoles, EMPLOYEE_PACKS } from "@/lib/agent-core/employee-packs";
import { OsCard, OsMetric, OsPageHeader, OsSectionTitle } from "./os-ui";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { AGENT_CENTER_PATH, PROVIDERS, PILOT_SCOPE_OPTIONS, type AgentCenterSnapshot, type ProviderId } from "@/lib/agent-core/agent-center-contract";

export async function requestCenter<T>(body?: object):Promise<T> {
  const {data,error}=await supabase.auth.getSession();
  if(error||!data.session)throw new Error("Sign in again to manage your agents.");
  const r=await fetch(AGENT_CENTER_PATH,{method:body?"POST":"GET",cache:"no-store",headers:{
    authorization:`Bearer ${data.session.access_token}`,...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok) {
    const failure=await r.json().catch(()=>null);
    if(failure?.error?.code==="PILOT_DISABLED")throw new Error("External agent access is not enabled in this environment.");
    if(failure?.error?.code==="PILOT_UNAVAILABLE")throw new Error("Pilot startup failed. Ask the platform administrator to check the project, database login and private migrations.");
    if(failure?.error?.code==="HUMAN_CONFIRMATION_REQUIRED")throw new Error("Verify your authenticator before changing a connection. Sign in again if the session is older than 15 minutes.");
    if(failure?.error?.code==="FORBIDDEN_ORIGIN")throw new Error("Agent Center is not authorized on this domain. Open DPG's approved application URL.");
    if(failure?.error?.code==="FRESH_SESSION_REQUIRED")throw new Error("Your owner session is no longer accepted. Sign out and back in.");
    const metadataMessages:Record<string,string>={
      PILOT_CONFIG_MISSING:"A required server setting is missing [PILOT_CONFIG_MISSING].",
      PILOT_CONFIG_PROJECT:"Supabase project configuration does not match [PILOT_CONFIG_PROJECT].",
      PILOT_CONFIG_KEY:"The configured API key is not a publishable key [PILOT_CONFIG_KEY].",
      PILOT_CONFIG_OWNER:"Owner configuration is invalid [PILOT_CONFIG_OWNER].",
      PILOT_CONFIG_ORIGIN:"Application origin configuration is invalid [PILOT_CONFIG_ORIGIN].",
      PILOT_CONFIG_ENCRYPTION:"Encryption configuration is invalid [PILOT_CONFIG_ENCRYPTION].",
      PILOT_CONFIG_ENROLLMENT:"Employee pilot enrollment is not enabled [PILOT_CONFIG_ENROLLMENT].",
      PILOT_CONFIG_TOOLS:"Pilot tool configuration is invalid [PILOT_CONFIG_TOOLS].",
      PILOT_CONFIG_DB_URL:"The database connection URL format is invalid [PILOT_CONFIG_DB_URL].",
      PILOT_CONFIG_DB_HOST:"The database URL and approved pooler hostname do not match [PILOT_CONFIG_DB_HOST].",
      PILOT_CONFIG_DB_LOGIN:"The database URL does not use the approved runtime login or session pooler port [PILOT_CONFIG_DB_LOGIN].",
      PILOT_DB_ROLE:"The database login failed the restricted-role check [PILOT_DB_ROLE].",
      PILOT_DB_AUTH:"The database rejected the configured login [PILOT_DB_AUTH].",
      PILOT_DB_NETWORK:"The database connection could not be established [PILOT_DB_NETWORK].",
      PILOT_DB_TLS:"The database TLS certificate could not be verified [PILOT_DB_TLS].",
      PILOT_DB_SCHEMA:"The database rejected access to a required schema object [PILOT_DB_SCHEMA].",
      PILOT_DB_FAILURE:"The database returned an unexpected error [PILOT_DB_FAILURE].",
      AGENT_METADATA_NETWORK:"HTTPS backend connection failed [AGENT_METADATA_NETWORK].",
      AGENT_METADATA_AUTH:"The backend rejected the server credential or function permissions [AGENT_METADATA_AUTH].",
      AGENT_METADATA_SCHEMA:"The HTTPS backend cannot find the installed agent bridge [AGENT_METADATA_SCHEMA].",
      AGENT_METADATA_RESPONSE:"The backend returned an unexpected bridge response [AGENT_METADATA_RESPONSE].",
      AGENT_METADATA_BACKEND:"The agent bridge returned a database or backend error [AGENT_METADATA_BACKEND].",
      AGENT_CENTER_UNAVAILABLE:"Agent Center encountered an unexpected server error [AGENT_CENTER_UNAVAILABLE]."
    };
    if(typeof failure?.error?.code==="string"&&Object.hasOwn(metadataMessages,failure.error.code))
      throw new Error(metadataMessages[failure.error.code]);
    if(r.status===429)throw new Error("The pilot request budget is full. Try again in a minute.");
    if(r.status===401||r.status===403)throw new Error("Sign in with your enrolled employee account and verify your authenticator.");
    if(r.status===409)throw new Error("The connection or selected capabilities are not available. Refresh and retry.");
    throw new Error("Agent Center request failed [HTTP "+r.status+"].");
  }
  return await r.json() as T;
}
const button="rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground disabled:cursor-not-allowed disabled:opacity-40";
const secondary="rounded-lg border border-[var(--os-border)] px-3 py-2 text-sm font-medium disabled:opacity-40";
const field="w-full rounded-lg border border-[var(--os-border)] bg-background px-3 py-2 text-sm";
const fmt=(n:number)=>new Date(n).toLocaleString();
export function AgentCenter(){
  const {data:employee,isLoading:loadingEmployee}=useOsSession();
  const roles=recognizedRoles(employee?.roles);
  if(loadingEmployee)return <OsCard>Loading employee permissions…</OsCard>;
  if(!roles.length || !employee)return <><OsPageHeader eyebrow="DPG OS" title="Agent Center"/><OsCard>An active employee role is required. External access must be explicitly enrolled by the platform administrator.</OsCard></>;
  return <EmployeeAgentCenter key={employee.userId} employeeId={employee.userId} roles={roles}/>;
}
function EmployeeAgentCenter({employeeId,roles}:{employeeId:string;roles:ReturnType<typeof recognizedRoles>}){
  const qc=useQueryClient();
  const query=useQuery({queryKey:["agent-center",employeeId],queryFn:()=>requestCenter<AgentCenterSnapshot>(),retry:false,refetchOnWindowFocus:true,refetchInterval:30000});
  const [provider,setProvider]=useState<ProviderId>("muse");
  const [label,setLabel]=useState("Personal agent");
  const [scopes,setScopes]=useState<string[]>([]);
  const [days,setDays]=useState(7);
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [disconnectId,setDisconnectId]=useState<string|null>(null);
  const [disconnectReason,setDisconnectReason]=useState("");
  const [issued,setIssued]=useState<{connectionId:string;token:string}|null>(null);
  const [renewable,setRenewable]=useState<{connectionId:string;accessToken:string;refreshToken:string;expiresAt:number}|null>(null);
  const [mode,setMode]=useState<"durable"|"pilot">("durable");
  const available=!!query.data&&!query.isError;
  const data=query.data;
  const durableMode=mode==="durable"&&data?.durableSetupEnabled===true;
  const allowedScopes=new Set(data?.tools.flatMap(t=>[...t.scopes])??[]);
  const selectedScopes=scopes.filter(s=>allowedScopes.has(s));
  const eligible=data?.tools.filter(t=>t.scopes.every(s=>selectedScopes.includes(s)))??[];
  const live=data?.connections.filter(c=>connectionState(c,data.externalReadsEnabled,Date.now(),data.durableRuntimeEnabled===true,data.nativeOAuthEnabled===true)==="Connected").length??0;
  async function mutate(payload:object){
    if(!available||busy)return;
    setBusy(true);setNotice("");setIssued(null);setRenewable(null);
    try{
      const result=await requestCenter<{ok?:boolean;token?:string;connectionId?:string;accessToken?:string;refreshToken?:string;expiresAt?:number}>(payload);
      if(result.token&&result.connectionId)setIssued({token:result.token,connectionId:result.connectionId});
      if(result.accessToken&&result.refreshToken&&result.connectionId&&result.expiresAt)setRenewable({connectionId:result.connectionId,accessToken:result.accessToken,refreshToken:result.refreshToken,expiresAt:result.expiresAt});
      setNotice("Request completed. Review the current connection status.");
      setConsent(false);
      await qc.invalidateQueries({queryKey:["agent-center",employeeId]});
      void qc.invalidateQueries({queryKey:["os-tasks"]});
      void qc.invalidateQueries({queryKey:["os-my-work"]});
    }catch(e){setNotice(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);}
  }
  function create(e:FormEvent){e.preventDefault();if(!consent)return;if(durableMode)void mutate({action:"create_durable",provider,label,scopes:["work.read"],consent:true});else if(eligible.length)void mutate({action:"create",provider,label,scopes:selectedScopes,days,consent:true});}
  if(data?.streamlinedOwnerPilot)return <StreamlinedAgentCenter data={data} available={available} error={query.error?.message} request={body=>requestCenter(body)} refresh={()=>query.refetch()}/>;
  return <div className="space-y-6">
    <OsPageHeader eyebrow="DPG OS / Intelligence" title="Agent Center" subtitle="Connect personal AI agents to DPG. Manage their permissions, authorization and execution history."/>
    {available&&data&&<AgentCoach data={data}/> }
    {!available&&<OsCard className="border-accent/40"><div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 text-accent"/><div><h2 className="font-semibold">{query.isLoading?"Checking connection setup":"Connection setup is not available"}</h2><p className="mt-1 text-sm text-muted-foreground">{query.isLoading?"Checking infrastructure…":(query.error?.message??"The pilot backend is unavailable.")}</p><button className={secondary+" mt-3"} onClick={()=>void query.refetch()} disabled={query.isFetching}>Check availability</button></div></div></OsCard>}
    {available&&<>
      {!data?.streamlinedOwnerPilot&&<PilotMfa onVerified={()=>void query.refetch()}/>}
      <OsCard><OsSectionTitle>Your external agent capabilities</OsSectionTitle>
        <p className="my-3 text-sm">External business reads are {data?.externalReadsEnabled?"enabled for authorized sessions":"locked pending runtime authorization verification"}.</p>
        {roles.map(role=><div key={role} className="mb-3"><p className="font-medium text-sm">{EMPLOYEE_PACKS[role].title}</p><p className="text-xs text-muted-foreground">{EMPLOYEE_PACKS[role].focus}</p></div>)}
        <p className="text-xs text-muted-foreground">Only server-reviewed, role-permitted tools appear below. {data?.streamlinedOwnerPilot?"Your connection stays authorized until its credential expires or you disconnect it.":"Connection scope and a fresh authorized employee session are also required."} Your external assistant provides the intelligence; DPG supplies business operations.</p>
      </OsCard>
      <ConnectionDiscoveryTest/>
    </>}
    <div className="grid gap-3 sm:grid-cols-3">
      <OsMetric label="Registered connections" value={available?String(data?.connections.length??0):"—"} icon={<Bot className="h-4 w-4"/>}/>
      <OsMetric label="Connected assistants" value={available?String(live):"—"} hint="Verified credential contact; not continuous online presence" icon={<Plug className="h-4 w-4"/>}/>
      <OsMetric label="Reviewed pilot tools" value={available?String(data?.tools.length??0):"—"} icon={<ShieldCheck className="h-4 w-4"/>}/>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <OsCard>
        <OsSectionTitle>Connect a personal agent</OsSectionTitle>
        <p className="mb-4 text-sm text-muted-foreground">Select a provider, choose minimum required access and authorize the connection. Provider compatibility must be verified separately.</p>
        <form onSubmit={create} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">{PROVIDERS.map(p=><button key={p.id} type="button" aria-pressed={provider===p.id} onClick={()=>setProvider(p.id)} className={`rounded-lg border p-3 text-left ${provider===p.id?"border-accent bg-accent/10":"border-[var(--os-border)]"}`}><span className="flex items-center gap-2 text-sm font-semibold"><Bot className="h-4 w-4"/>{p.name}</span><span className="mt-1 block text-xs text-muted-foreground">{p.description}</span></button>)}</div>
          <label className="block space-y-1 text-sm font-medium">Connection name<input className={field} value={label} maxLength={100} required onChange={e=>setLabel(e.target.value)}/></label>
          {data?.durableSetupEnabled&&<fieldset className="space-y-2"><legend className="text-sm font-medium">Connection type</legend><label className="flex gap-2 text-sm"><input type="radio" name="mode" checked={durableMode} onChange={()=>{setMode("durable");setConsent(false);}}/>Persistent Operator connection</label><label className="flex gap-2 text-sm"><input type="radio" name="mode" checked={!durableMode} onChange={()=>{setMode("pilot");setConsent(false);}}/>Short-lived pilot connection</label></fieldset>}
          {durableMode?<div className="rounded-lg border p-3 text-sm"><strong>One-time authorization</strong><p className="mt-1 text-xs text-muted-foreground">Personal assigned-work summaries only. A compatible custom Operator client must securely rotate refresh credentials. No routine human reauthorization; disconnect at any time. Manual bearer MCP is available to compatible custom clients; native provider OAuth is not available yet.</p></div>:<>
          <label className="block space-y-1 text-sm font-medium">Credential expiration<select className={field} value={days} onChange={e=>setDays(Number(e.target.value))}><option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option></select></label>
          <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Reviewed connection permissions</legend>{PILOT_SCOPE_OPTIONS.filter(s=>allowedScopes.has(s.id)).map(s=><label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedScopes.includes(s.id)} onChange={e=>setScopes(old=>e.target.checked?[...old,s.id]:old.filter(v=>v!==s.id))}/>{s.label}</label>)}</fieldset>
          <p className="text-xs text-muted-foreground">{available?`${eligible.length} reviewed tools match these permissions.`:"Reviewed capabilities will appear once the backend is available."} Direct agent writes are disabled. If authorized, task requests require employee approval.</p></>}
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{durableMode?"I authorize ongoing access to my assigned-work summaries until revoked or invalidated.":"I authorize this agent to access the selected business information. I can revoke access at any time."}</label>
          <button className={button} type="submit" disabled={!available||busy||!consent||!label.trim()||(!durableMode&&!eligible.length)}>{durableMode?"Create persistent connection":"Create connection"}</button>
        </form>
      </OsCard>
      <div className="space-y-5">
        <OsCard><OsSectionTitle>My connections</OsSectionTitle>{!available?<p className="text-sm text-muted-foreground">Connection records unavailable.</p>:!data?.connections.length?<p className="text-sm text-muted-foreground">No connections registered.</p>:data.connections.map(c=><div key={c.id} className="border-t border-[var(--os-border)] py-4 first:border-t-0"><div className="flex justify-between gap-2"><div><p className="break-all font-semibold">{c.label}</p><p className="text-xs text-muted-foreground">{PROVIDERS.find(p=>p.id===c.provider)?.name??c.provider} · {connectionState(c,data.externalReadsEnabled,Date.now(),data.durableRuntimeEnabled===true,data.nativeOAuthEnabled===true)}</p></div><KeyRound className="h-5 w-5 text-muted-foreground"/></div><p className="mt-2 text-xs text-muted-foreground">{c.durable?<>{c.durable.transport==="oauth"?"Persistent OAuth":"Persistent Operator"} · {c.durable.consentCurrent?"Consent recorded":"Consent invalidated"}<br/>Credential generation: {c.durable.generation??"Not issued"} · {c.durable.refreshAvailable?"Renewable":"Reconnect required"}</>:<>Connection expires: {fmt(c.expiresAt)}<br/>Delegation: {c.delegationExpiresAt&&c.delegationExpiresAt>Date.now()?`Until ${fmt(c.delegationExpiresAt)}`:"Not authorized"}</>}</p><p className="mt-2 text-xs">{c.scopes.join(" · ")}</p><p className="mt-2 text-xs text-muted-foreground">First verified contact: {c.firstSeenAt?fmt(c.firstSeenAt):"Not yet"}<br/>Last verified contact: {c.lastSeenAt?fmt(c.lastSeenAt):"Not yet"}</p>{c.status!=="revoked"&&<div className="mt-3 flex flex-wrap gap-2">{!c.durable&&c.status==="active"&&<><button className={secondary} disabled={busy} onClick={()=>{if(window.confirm(data.streamlinedOwnerPilot?"Authorize this connection until its selected expiry or revocation?":"Authorize this scoped agent session for up to 15 minutes?"))void mutate({action:"authorize",connectionId:c.id,consent:true});}}>{data.streamlinedOwnerPilot?"Authorize access":"Authorize session"}</button><button className={secondary} disabled={busy} onClick={()=>{if(window.confirm("Rotate this credential? The old credential and delegation will stop working."))void mutate({action:"rotate",connectionId:c.id,consent:true});}}>Rotate</button></>}<button className={secondary} disabled={busy} onClick={()=>{if(window.confirm("Disconnect this assistant and revoke its credentials?"))void mutate({action:"revoke",connectionId:c.id,consent:true});}}>Disconnect</button></div>}</div>)}</OsCard>
        {renewable&&<OsCard className="border-accent/40"><OsSectionTitle>Persistent connection credentials</OsSectionTitle><p className="mb-3 text-xs text-muted-foreground">Shown once. Save only in a trusted client's secure credential store. Never paste into a chat or share with another employee. Access expires at {fmt(renewable.expiresAt)}; the refresh credential is required to renew. If lost, disconnect and create a new connection.</p>
          {(["accessToken","refreshToken"] as const).map(key=><div key={key} className="mb-3"><p className="text-sm font-medium">{key==="accessToken"?"Access credential":"Refresh credential"}</p><code className="block break-all rounded bg-background p-3 text-xs">{renewable[key]}</code><button className={secondary+" mt-2"} disabled={!navigator.clipboard} onClick={()=>void navigator.clipboard.writeText(renewable[key]).then(()=>setNotice("Credential copied.")).catch(()=>setNotice("Unable to copy."))}>Copy {key==="accessToken"?"access":"refresh"} credential</button></div>)}
          <p className="text-xs text-muted-foreground">Operator v2: /api/agent/v2/token, /api/agent/v2/tools, /api/agent/v2/execute. Bearer MCP: /api/mcp/v2. The client must serialize refresh and atomically replace both secrets. MCP itself does not perform the refresh exchange.</p><button className={secondary+" mt-3"} onClick={()=>setRenewable(null)}>Dismiss credentials</button>
        </OsCard>}
        {issued&&<OsCard className="border-accent/40"><OsSectionTitle>One-time connection credential</OsSectionTitle><p className="mb-2 text-xs text-muted-foreground">Store securely in the approved agent client. {data?.streamlinedOwnerPilot?"This credential is ready for the selected capabilities. It expires on the selected date or when revoked.":"This credential is not a database token and does not authorize a session by itself."}</p><code className="block break-all rounded bg-background p-3 text-xs">{issued.token}</code><div className="mt-3 flex gap-2"><button className={secondary} disabled={!navigator.clipboard} onClick={()=>void navigator.clipboard.writeText(issued.token).then(()=>setNotice("Credential copied.")).catch(()=>setNotice("Unable to copy."))}>Copy</button><button className={secondary} onClick={()=>setIssued(null)}>Dismiss credential</button></div></OsCard>}
        <OsCard><OsSectionTitle>Setup guide</OsSectionTitle><div className="space-y-3">{["Create a scoped DPG connection",data?.streamlinedOwnerPilot?"Copy your authorized connection credential":"Authorize a short-lived employee session","Configure a compatible client using its secure connection settings","Test discovery and an approved read operation"].map((s,i)=><div key={s} className="flex items-center gap-2 text-sm"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/10 text-accent">{i+1}</span>{s}<ChevronRight className="ml-auto h-4 w-4 text-muted-foreground"/></div>)}</div><p className="mt-4 text-xs text-muted-foreground">MCP: /api/mcp (Streamable HTTP, bearer credential). Operator: GET /api/agent/v1/tools and POST /api/agent/v1/execute. Provider-specific support and OAuth compatibility must be verified; no embedded model is required for these reads.</p></OsCard>
      </div>
    </div>
    {available&&data?.companyAgents&&<OsCard>
      <OsSectionTitle>Company assistant management</OsSectionTitle>
      <p className="my-2 text-sm text-muted-foreground">Review registered assistants across this DPG deployment. Disconnect revokes access and records your identity and reason. It does not delete business records or grant access to the employee's AI account.</p>
      {data.companyAgents.truncated&&<p role="status" className="text-sm">Showing the first 100 connections, with non-revoked connections first. This is not the complete company inventory.</p>}
      {!data.companyAgents.connections.length&&<p className="text-sm">No company connections registered.</p>}
      {data.companyAgents.connections.map(c=><div key={c.id} className="space-y-2 border-t border-[var(--os-border)] py-3 text-sm">
       <div className="flex flex-wrap justify-between gap-2"><strong>{c.label}</strong><span>{connectionState(c,data.externalReadsEnabled,Date.now(),data.durableRuntimeEnabled===true,data.nativeOAuthEnabled===true)}</span></div>
       <p className="text-xs text-muted-foreground">{PROVIDERS.find(p=>p.id===c.provider)?.name??c.provider} · Employee ID: {c.employeeId}</p>
       <p className="text-xs">{c.scopes.join(" · ")} · Last contact: {c.lastSeenAt?fmt(c.lastSeenAt):"Not yet"}</p>
       {c.status!=="revoked"&&(disconnectId===c.id?<form onSubmit={e=>{e.preventDefault();if(!disconnectReason.trim()||busy)return;void mutate({action:"company_disconnect",connectionId:c.id,revision:c.revision,reason:disconnectReason.trim(),consent:true});setDisconnectId(null);setDisconnectReason("");}} className="space-y-2">
         <label className="block text-sm">Reason for disconnect<input className={field} maxLength={300} required value={disconnectReason} onChange={e=>setDisconnectReason(e.target.value)}/></label>
         <button className={button} type="submit" disabled={busy||!disconnectReason.trim()}>Confirm disconnect</button> <button type="button" className={secondary} onClick={()=>{setDisconnectId(null);setDisconnectReason("");}}>Cancel</button>
       </form>:<button className={secondary} disabled={busy} onClick={()=>{setDisconnectId(c.id);setDisconnectReason("");}}>Disconnect assistant</button>)}
      </div>)}
      <OsSectionTitle>Recent company disconnect history</OsSectionTitle>
      {!data.companyAgents.disconnectHistory.length?<p className="text-sm">No administrative disconnects recorded.</p>:data.companyAgents.disconnectHistory.map(a=><div key={a.id} className="border-t py-2 text-xs"><p>{a.reason} · {fmt(Date.parse(a.createdAt))}</p><p className="break-all text-muted-foreground">Administrator: {a.actorId} · Employee: {a.employeeId} · Connection: {a.connectionId}</p></div>)}
    </OsCard>}
    {notice&&<p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {available&&data?.externalTaskRequestsEnabled&&<OsCard><OsSectionTitle>External action reviews</OsSectionTitle><p className="mb-3 text-sm text-muted-foreground">Latest 25 task requests. Approve only after reviewing the exact saved task. Approval creates one self-assigned follow-up; rejecting creates none. Requests expire after 15 minutes.</p>{!data.taskRequests?.length?<p className="text-sm">No task requests recorded.</p>:data.taskRequests.map(r=><article key={r.requestId} className="space-y-2 rounded-lg border p-3 mb-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong className="break-words">{r.title}</strong><span>{r.status}</span></div><p className="whitespace-pre-wrap break-words">{r.description||"No description"}</p><p>Priority: {r.priority} · Due: {new Date(r.dueAt).toLocaleString()}</p><p className="text-xs text-muted-foreground">Connection: {data.connections.find(c=>c.id===r.connectionId)?.label??r.connectionId} · Expires: {new Date(r.expiresAt).toLocaleString()}</p>{r.taskId&&<p className="text-xs">Saved task ID: {r.taskId}</p>}{r.status==="PENDING"&&<div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={()=>{if(window.confirm("Approve this exact task for yourself?"))void mutate({action:"decide_task",requestId:r.requestId,decision:"APPROVED",consent:true});}}>Approve and create task</button><button className={secondary} disabled={busy} onClick={()=>{if(window.confirm("Reject this request?"))void mutate({action:"decide_task",requestId:r.requestId,decision:"REJECTED",consent:true});}}>Reject</button></div>}</article>)}</OsCard>}
    <OsCard><div className="mb-3 flex items-center gap-2"><Activity className="h-5 w-5 text-accent"/><h2 className="font-semibold">Recent execution activity</h2></div>{!available?<p className="text-sm text-muted-foreground">Activity unavailable.</p>:!data?.activity.length?<p className="text-sm text-muted-foreground">No recorded agent activity.</p>:data.activity.map(a=><div key={a.executionId+":"+a.phase} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--os-border)] py-3 text-sm"><span>{a.operation.replaceAll("_"," ")}</span><span className="text-muted-foreground">{a.phase} · {fmt(Date.parse(a.createdAt))}</span></div>)}</OsCard>
    <OsCard><OsSectionTitle>Capability directory</OsSectionTitle>{!available?<p className="text-sm text-muted-foreground">Only pilot-reviewed capabilities will be listed here.</p>:data?.tools.map(t=><div key={t.name} className="border-t border-[var(--os-border)] py-3"><p className="text-sm font-medium">{t.name.replaceAll("_"," ")}</p><p className="text-xs text-muted-foreground">{t.module} · {t.scopes.join(" · ")}</p></div>)}</OsCard>
  </div>;
}
