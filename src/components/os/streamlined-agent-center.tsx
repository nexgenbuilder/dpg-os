import { AgentCoach } from "./agent-coach";
import {useRef,useState,type FormEvent} from "react";
import {Activity,Bot,Copy,KeyRound,Plus,Settings2} from "lucide-react";
import {OsCard,OsPageHeader,OsPill,OsSectionTitle} from "./os-ui";
import {PROVIDERS,PILOT_SCOPE_OPTIONS,type AgentCenterSnapshot,type ProviderId,type AgentCenterConnection} from "@/lib/agent-core/agent-center-contract";
import {connectionState} from "@/lib/agent-core/agent-connection-state";

const primary="min-h-11 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-40";
const secondary="min-h-10 rounded-lg border border-[var(--os-border)] px-3 py-2 text-sm font-medium disabled:opacity-40";
const field="min-h-11 w-full rounded-lg border border-[var(--os-border)] bg-background px-3 py-2 text-sm";
const fmt=(n:number)=>new Date(n).toLocaleString();
const providerName=(id:ProviderId)=>PROVIDERS.find(p=>p.id===id)?.name??id;
type Issued={connectionId:string;token:string;label:string;provider:ProviderId};
type MutationResult={connectionId?:string;token?:string;ok?:boolean};
type Props={data:AgentCenterSnapshot;available:boolean;error?:string|undefined;refresh:()=>Promise<unknown>;request:(body:object)=>Promise<MutationResult>};

/** Owner-preview view. Discovery remains a protocol feature, not a setup step.
 * A newly issued key is held only in this mounted component, never browser storage.
 * Replacing a key must be explicitly confirmed; it invalidates the old key. */
export function StreamlinedAgentCenter({data,available,error,refresh,request}:Props){
 const [adding,setAdding]=useState(false);
 const [provider,setProvider]=useState<ProviderId>("muse");
 const [label,setLabel]=useState("");
 const [days,setDays]=useState(30);
 const [custom,setCustom]=useState(false);
 const [chosen,setChosen]=useState<string[]>([]);
 const [busy,setBusy]=useState<string|null>(null);
 const lock=useRef(false);
 const [notice,setNotice]=useState("");
 const [keys,setKeys]=useState<Record<string,Issued>>({});
 const [revealed,setRevealed]=useState<Record<string,boolean>>({});
 const scopes=[...new Set(data.tools.flatMap(t=>[...t.scopes]))];
 const readScopes=scopes.filter(s=>s.endsWith(".read"));
 const selected=custom?chosen.filter(s=>scopes.includes(s)):readScopes;
 const eligible=data.tools.filter(t=>t.scopes.every(s=>selected.includes(s)));
 const connected=data.connections.filter(c=>connectionState(c,data.externalReadsEnabled)==="Connected").length;
 const pending=Object.values(keys).filter(k=>!data.connections.some(c=>c.id===k.connectionId));
 const removeKey=(id:string)=>{setKeys(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!==id)));setRevealed(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!==id)));};
 async function copy(value:string,description:string){
  try{await navigator.clipboard.writeText(value);setNotice(description+" copied.");}catch{setNotice("Clipboard unavailable. Select and copy the displayed value manually.");}
 }
 async function mutate(body:object,id:string,agent?:{label:string;provider:ProviderId}){
  if(!available||lock.current)return;
  lock.current=true;setBusy(id);setNotice("");
  try{
   const result=await request(body);
   if(result.token&&result.connectionId&&agent){
    const item={connectionId:result.connectionId,token:result.token,...agent};
    setKeys(old=>({...old,[item.connectionId]:item}));
    setRevealed(old=>({...old,[item.connectionId]:false}));
    setNotice("Operator key generated. Copy it into your agent's secure connection settings.");
    setAdding(false);setLabel("");setCustom(false);setChosen([]);
   }else{setNotice("Agent settings updated.");}
   if("action" in body&&body.action==="revoke")removeKey(id);
   try{await refresh();}catch{setNotice("The change was saved, but the agent list could not refresh. Your newly generated key is still available here.");}
  }catch(e){setNotice(e instanceof Error?e.message:"Unable to update agent.");}
  finally{lock.current=false;setBusy(null);}
 }
 function create(event:FormEvent){
  event.preventDefault();
  if(!label.trim()||!eligible.length)return;
  void mutate({action:"create",provider,label:label.trim(),scopes:selected,days,consent:true},"new",{label:label.trim(),provider});
 }
 function keyPanel(item:Issued){
  return <div className="mt-4 space-y-3 rounded-lg border border-accent/50 bg-accent/5 p-4">
    <div className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-accent"/><strong className="text-sm">Your new operator key</strong></div>
    <p className="text-xs text-muted-foreground">Copy this key now. It belongs only to {item.label}. DPG stores a hash, so it cannot display the original key again after this screen is closed.</p>
    <input aria-label="New operator key" className={field+" font-mono"} type={revealed[item.connectionId]?"text":"password"} value={item.token} readOnly autoComplete="off" spellCheck={false} onFocus={e=>e.target.select()}/>
    <div className="flex flex-wrap gap-2">
     <button className={primary} type="button" onClick={()=>void copy(item.token,"Operator key")}><Copy className="mr-2 inline h-4 w-4"/>Copy key</button>
     <button className={secondary} type="button" onClick={()=>setRevealed(old=>({...old,[item.connectionId]:!old[item.connectionId]}))}>{revealed[item.connectionId]?"Hide":"Reveal"}</button>
     <button className={secondary} type="button" onClick={()=>{if(window.confirm("Have you saved this key? You will not be able to reveal it again."))removeKey(item.connectionId);}}>Done</button>
    </div>
   </div>;
 }
 function endpointPanel(){
  return <div className="mt-4 space-y-2 rounded-lg border border-[var(--os-border)] p-3">
    <p className="text-sm font-medium">Connect in your AI app</p>
    <p className="text-xs text-muted-foreground">Add the MCP server URL and use the operator key as the Bearer credential in a compatible client's secure settings. No manual tool discovery is needed.</p>
    <div className="flex flex-wrap gap-2"><button className={secondary} type="button" onClick={()=>void copy(window.location.origin+"/api/agent/v1/bootstrap","Agent bootstrap URL")}><Copy className="mr-1 inline h-4 w-4"/>Copy bootstrap URL</button><button className={secondary} type="button" onClick={()=>void copy(window.location.origin+"/api/mcp","MCP server URL")}><Copy className="mr-1 inline h-4 w-4"/>Copy MCP URL</button><button className={secondary} type="button" onClick={()=>void copy(window.location.origin+"/api/agent/v1","Operator API base URL")}>Copy API base URL</button></div>
    <details className="text-xs text-muted-foreground"><summary className="cursor-pointer py-2">Technical connection details</summary><p className="break-all">MCP: /api/mcp (Streamable HTTP)</p><p className="break-all">Operator API: GET /api/agent/v1/tools · POST /api/agent/v1/execute</p><p className="mt-1">Authorization: Bearer &lt;operator key&gt;. Provider support varies; select a client that accepts a custom URL and bearer credentials.</p></details>
   </div>;
 }
 function agentCard(c:AgentCenterConnection){
  const state=connectionState(c,data.externalReadsEnabled);
  const expired=c.expiresAt<=Date.now();
  const keyActive=typeof c.credentialExpiresAt==="number"&&c.credentialExpiresAt>Date.now()&&c.status==="active"&&!expired;
  const authorized=!!c.delegationExpiresAt&&c.delegationExpiresAt>Date.now()&&c.status==="active";
  const issued=keys[c.id];
  const maximum=[...new Set([...c.scopes,...scopes])].sort();
  const canExpand=maximum.length>c.scopes.length&&maximum.every(s=>scopes.includes(s));
  return <OsCard key={c.id}>
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="flex min-w-0 gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent"><Bot className="h-6 w-6"/></span><div className="min-w-0"><h3 className="break-words text-base font-semibold">{c.label}</h3><p className="text-xs text-muted-foreground">{providerName(c.provider)}</p></div></div>
    <OsPill label={state} tone={state==="Connected"?"good":state==="Awaiting first contact"?"accent":"muted"}/>
   </div>
   <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
    <div><p className="text-xs text-muted-foreground">Operator key</p><p className="mt-1 font-medium">{keyActive?"Issued · ••••••••••••":c.status==="revoked"?"Revoked":expired?"Expired":"Not active"}</p></div>
    <div><p className="text-xs text-muted-foreground">Access</p><p className="mt-1 font-medium">{authorized?"Authorized":"Not authorized"}</p></div>
    <div><p className="text-xs text-muted-foreground">Expires</p><p className="mt-1">{fmt(c.expiresAt)}</p></div>
    <div><p className="text-xs text-muted-foreground">Last verified contact</p><p className="mt-1">{c.lastSeenAt?fmt(c.lastSeenAt):"Not yet connected"}</p></div>
   </div>
   <div className="mt-4 flex flex-wrap gap-1.5">{c.scopes.map(s=><OsPill key={s} label={PILOT_SCOPE_OPTIONS.find(p=>p.id===s)?.label??s}/>)}</div>
   {c.status==="active"&&!expired&&<>
    {issued?keyPanel(issued):<p className="mt-4 text-xs text-muted-foreground">Your original key is not recoverable. If you didn't save it, generate a replacement for this agent.</p>}
    {endpointPanel()}
    <div className="mt-4 flex flex-wrap gap-2">
     {canExpand&&<button className={primary} disabled={!available||busy!==null||!keyActive} onClick={()=>{const extra=maximum.filter(s=>!c.scopes.includes(s)).map(s=>PILOT_SCOPE_OPTIONS.find(p=>p.id===s)?.label??s).join(", ");if(window.confirm("Grant "+c.label+" all currently reviewed staging capabilities until its existing expiry? Additional permissions: "+extra+". Includes internal rehearsal drafts where available; no customer delivery or payments. Your existing key stays valid."))void mutate({action:"expand_owner_scopes",connectionId:c.id,scopes:maximum,consent:true},c.id);}}>Grant all reviewed capabilities</button>}
     {!authorized&&<button className={primary} disabled={!available||busy!==null} onClick={()=>{if(window.confirm("Authorize this agent's existing permissions until expiry?"))void mutate({action:"authorize",connectionId:c.id,consent:true},c.id);}}>Authorize access</button>}
     <button className={secondary} disabled={!available||busy!==null} onClick={()=>{if(window.confirm("Generate a replacement key for "+c.label+"? The previous key will stop working immediately."))void mutate({action:"rotate",connectionId:c.id,consent:true},c.id,{label:c.label,provider:c.provider});}}>{busy===c.id?"Updating…":"Generate replacement key"}</button>
     <button className={secondary+" text-destructive"} disabled={!available||busy!==null} onClick={()=>{if(window.confirm("Disconnect "+c.label+" and revoke its key?"))void mutate({action:"revoke",connectionId:c.id,consent:true},c.id);}}>Disconnect</button>
    </div>
   </>}
   {c.status==="active"&&expired&&<p className="mt-4 text-sm text-muted-foreground">This credential expired. Add an agent to issue a new connection.</p>}
   {c.status==="suspended"&&<p className="mt-4 text-sm text-muted-foreground">This agent's access is paused.</p>}
  </OsCard>;
 }
 return <div className="space-y-5">
  <OsPageHeader eyebrow="DPG OS / Intelligence" title="Your AI agents" subtitle="One agent. One operator key. Connect once and collaborate from your AI app." actions={<button className={primary} disabled={!available} onClick={()=>setAdding(v=>!v)}><Plus className="mr-2 inline h-4 w-4"/>{adding?"Cancel":"Add agent"}</button>}/>
  {available&&<AgentCoach data={data}/> }
  {!available&&<OsCard><p className="text-sm">{error??"Connection settings are temporarily unavailable."}</p><button className={secondary+" mt-3"} onClick={()=>void refresh()}>Refresh</button></OsCard>}
  <div className="flex flex-wrap gap-2 text-sm"><OsPill label={data.connections.filter(c=>c.status==="active").length+" registered"}/><OsPill label={connected+" verified connections"} tone={connected?"good":"muted"}/><OsPill label="Persistent scoped access"/></div>
  {notice&&<p role="status" className="rounded-lg border border-[var(--os-border)] p-3 text-sm">{notice}</p>}
  {(adding||(!data.connections.length&&!pending.length))&&<OsCard><OsSectionTitle>Add an AI agent</OsSectionTitle>
   <form onSubmit={create} className="space-y-4">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{PROVIDERS.map(p=><button key={p.id} type="button" aria-pressed={provider===p.id} onClick={()=>{setProvider(p.id);}} className={secondary+(provider===p.id?" border-accent bg-accent/10 text-accent":"")}>{p.name}</button>)}</div>
    <label className="block space-y-1 text-sm font-medium">Agent name<input className={field} value={label} placeholder={providerName(provider)+" executive assistant"} maxLength={100} required onChange={e=>setLabel(e.target.value)}/></label>
    <div className="rounded-lg border border-[var(--os-border)] p-3">
     <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{custom?"Custom permissions":"All currently available read capabilities"}</strong><button type="button" className={secondary} onClick={()=>{setChosen(readScopes);setCustom(!custom);}}><Settings2 className="mr-1 inline h-4 w-4"/>{custom?"Use defaults":"Customize"}</button></div>
     <div className="mt-3 space-y-2">{PILOT_SCOPE_OPTIONS.filter(s=>(custom?scopes:readScopes).includes(s.id)).map(s=>custom?<label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(s.id)} onChange={e=>setChosen(old=>e.target.checked?[...old,s.id]:old.filter(v=>v!==s.id))}/>{s.label}</label>:<OsPill key={s.id} label={s.label}/>)}</div>
     {custom&&<button type="button" className={secondary+" mt-2"} onClick={()=>setChosen(scopes)}>Select all reviewed permissions</button>}
     <p className="mt-3 text-xs text-muted-foreground">{eligible.length} available operations. Enable draft permissions with Customize to create internal rehearsal invoices and bids. No external sends or payments.</p>
    </div>
    <label className="block space-y-1 text-sm font-medium">Key validity<select className={field} value={days} onChange={e=>setDays(Number(e.target.value))}><option value={30}>30 days</option><option value={7}>7 days</option><option value={1}>1 day</option></select></label>
    <p className="text-xs text-muted-foreground">Generating a key authorizes the named agent to use the selected read and rehearsal draft permissions even when you are logged out, until expiry or disconnection.</p>
    <button className={primary} type="submit" disabled={!available||busy!==null||!label.trim()||!eligible.length}><KeyRound className="mr-2 inline h-4 w-4"/>{busy==="new"?"Generating…":"Generate operator key"}</button>
   </form>
  </OsCard>}
  {pending.map(item=><OsCard key={item.connectionId}><h3 className="font-semibold">{item.label} · {providerName(item.provider)}</h3>{keyPanel(item)}{endpointPanel()}</OsCard>)}
  <div className="grid gap-4 xl:grid-cols-2">{data.connections.map(agentCard)}</div>
  <OsCard><details><summary className="cursor-pointer text-sm font-semibold"><Activity className="mr-2 inline h-4 w-4"/>Recent agent activity</summary><div className="mt-3 space-y-2">{data.activity.length?data.activity.map(a=><div key={a.executionId+":"+a.phase} className="flex flex-wrap justify-between gap-2 border-t border-[var(--os-border)] pt-2 text-xs"><span>{data.connections.find(c=>c.id===a.connectionId)?.label??"Agent"} · {a.operation.replaceAll("_"," ")}</span><span>{a.phase} · {fmt(Date.parse(a.createdAt))}</span></div>):<p className="text-sm text-muted-foreground">No recorded operations yet.</p>}</div></details></OsCard>
 </div>;
}
