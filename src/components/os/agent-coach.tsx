import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { onboarding } from "@/lib/agent-core/onboarding";
import { connectionState } from "@/lib/agent-core/agent-connection-state";
import type { AgentCenterSnapshot } from "@/lib/agent-core/agent-center-contract";
import { withReleaseSchema } from "@/lib/release-schema";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { OsCard } from "./os-ui";
import { OsButton, OsSelect, OsTextarea } from "./os-form";

type Guide = ReturnType<typeof onboarding>;
type Turn = {id:string;prompt:string;reply:string|null;status:string;created_at:string;execution_id:string|null};
type Props = {data:AgentCenterSnapshot; inbox?:boolean};
export function AgentCoach({data,inbox=false}:Props){
 const {data:employee}=useOsSession();
 const [chosen,setChosen]=useState("");
 if(!employee)return null;
 const connected=data.connections.filter(c=>connectionState(c,data.externalReadsEnabled,Date.now(),!!data.durableRuntimeEnabled,!!data.nativeOAuthEnabled)==="Connected");
 const selected=connected.find(c=>c.id===chosen)??(!chosen&&connected.length===1?connected[0]:undefined);
 const tools=selected?data.tools.filter(t=>t.scopes.every(s=>selected.scopes.includes(s))):[];
 const guide=onboarding(employee.roles,tools);
 const ready=!!data.streamlinedOwnerPilot&&employee.isOwner&&guide.reads.includes("read_ask_inbox")&&guide.drafts.includes("reply_ask_turn");
 const scopeKey=[employee.userId,selected?.id??"tour",...guide.roles,...tools.map(t=>t.name).sort()].join(".");
 return <OsCard>
   <div className="grid gap-3 sm:grid-cols-2">
     <div><h2 className="font-semibold text-lg">{inbox?"Personal agent inbox":"Learn DPG OS with your agent"}</h2>
       <p className="text-sm text-muted-foreground">{guide.roles.join(" · ")} · {guide.pages.length} workspace pages</p></div>
     <label className="text-sm">Your connection
       <OsSelect value={selected?.id??""} onChange={e=>setChosen(e.target.value)}>
         <option value="" disabled>{connected.length?"Choose your agent":"No verified connection"}</option>
         {connected.map(c=><option key={c.id} value={c.id}>{c.label} · {c.provider} · {c.id.slice(-6)}</option>)}
       </OsSelect>
     </label>
   </div>
   {!selected&&<p className="mt-3 text-sm">You can explore the pages now. To practice together, verify your connection in <a className="underline" href="/os/agents">Agent Center</a> and choose it above.</p>}
   {inbox&&selected&&ready?<Inbox key={scopeKey} connection={selected.id} user={employee.userId}/>:
    <>{inbox&&selected&&<p className="my-3 text-sm">This connection cannot use the personal inbox. Use the walkthrough in your authorized agent app.</p>}
     <Walkthrough key={scopeKey} storageKey={"dpg.guide.v1."+scopeKey} guide={guide} connected={!!selected} ready={ready}/></>}
 </OsCard>;
}

function Walkthrough({guide,storageKey,connected,ready}:{guide:Guide;storageKey:string;connected:boolean;ready:boolean}){
 const [page,setPage]=useState(()=>{
  try{return localStorage.getItem(storageKey)??"";}catch{return "";}
 });
 const [fallback,setFallback]=useState(false);
 const index=Math.max(0,guide.pages.findIndex(p=>p.path===page));
 const current=guide.pages[index];
 if(!current)return null;
 const move=(path:string)=>{
   setPage(path);setFallback(false);
   try{localStorage.setItem(storageKey,path);}catch{/* Navigation still works without browser storage. */}
 };
 const prompt="Refresh the authenticated DPG agent pack with your existing connection. Start the onboarding guide at "+current.path+". Confirm my role and permissions. Explain one page at a time, what I do, what you can do, what needs approval and how to check the result. Use only synthetic examples. Ask before a read and make no business changes. Pause after each step.";
 return <div className="mt-4 space-y-3 text-sm">
   <div className="flex flex-wrap items-center justify-between gap-2">
     <strong>{current.area} · {index+1} of {guide.pages.length}</strong>
     <a href={current.path} className="underline">Open {current.title}</a>
   </div>
   <progress aria-label="Current tour step" className="block h-1.5 w-full accent-[var(--os-accent)]" value={index+1} max={guide.pages.length}/>
   <OsSelect aria-label="Tour page" value={current.path} onChange={e=>move(e.target.value)}>
     {guide.pages.map(p=><option key={p.path} value={p.path}>{p.title}</option>)}
   </OsSelect>
   <p>{current.summary}</p><p className="text-muted-foreground">{current.tip}</p>
   <div className="flex flex-wrap gap-2">
     <OsButton variant="ghost" disabled={!index} onClick={()=>move(guide.pages[index-1]!.path)}>Back</OsButton>
     <OsButton onClick={()=>move(guide.pages[index+1]?.path??guide.pages[0]!.path)}>{index===guide.pages.length-1?"Restart":"Next page"}</OsButton>
     {connected&&<OsButton variant="ghost" onClick={async()=>{try{await navigator.clipboard.writeText(prompt);toast.success("Paste the walkthrough request into your agent app.");}catch{setFallback(true);}}}>Copy coaching request</OsButton>}
     {ready&&<a className="self-center underline" href="/os/ask">Practice in Ask DPG</a>}
   </div>
   {fallback&&<OsTextarea readOnly value={prompt}/>}
   <div className="rounded-lg border p-3 space-y-2">
     <strong>First exercise</strong>
     {guide.exercises.map(e=><button className="block text-left underline" key={e.task} onClick={()=>move(e.path)}>{e.task}</button>)}
     <p>Check the source together. Explain what you would correct, who can approve it and what still needs a decision.</p>
   </div>
   {connected&&<details><summary className="cursor-pointer">What we can do together · {guide.reads.length} reads · {guide.drafts.length} internal actions</summary>
    <p className="my-2">Page access and agent access differ. Confirm the live tool list before practicing. Drafts never authorize sending, approval or payment.</p>
    {Object.entries({Read:guide.reads,"Internal action":guide.drafts}).map(([label,names])=><div key={label}><b>{label}</b><ul className="grid gap-1 sm:grid-cols-2">{names.map(n=><li key={n}>{n.replaceAll("_"," ")}</li>)}</ul></div>)}
   </details>}
 </div>;
}

async function ask(action:string,connection:string,extra:Record<string,string>={}){
 const {data,error}=await withReleaseSchema(supabase).rpc("ask_personal_agent",{action,p:{connection,...extra}});
 if(error)throw Error(error.code==="P0001"?error.message:"Inbox unavailable. Check your connection and refresh.");
 return data;
}
function Inbox({connection,user}:{connection:string;user:string}){
 const history=useQuery({queryKey:["personal-inbox",user,connection],gcTime:0,retry:false,
   queryFn:async()=>await ask("history",connection) as Turn[],
   refetchInterval:q=>q.state.data?.some(t=>t.status==="Waiting for agent")?15000:false});
 const [prompt,setPrompt]=useState("");
 const [pendingId,setPendingId]=useState("");
 const [busy,setBusy]=useState(false);
 async function send(action:string,id:string){
  setBusy(true);
  try{
   if(action==="ask")setPendingId(id);
   await ask(action,connection,action==="ask"?{id,prompt:prompt.trim()}:{id});
   if(action==="ask"){setPrompt("");setPendingId("");}
   await history.refetch();
  }catch(e){toast.error(e instanceof Error?e.message:"Refresh inbox.");}finally{setBusy(false);}
 }
 return <div className="space-y-3 mt-4 text-sm">
   <p>Only the selected personal agent can pick up this question. It needs to check its inbox from its own app. Pending requests expire in 24 hours. Use synthetic data only.</p>
   <OsTextarea aria-label="Ask your selected agent" placeholder="What would you like to learn?" disabled={busy} value={prompt} maxLength={2000} onChange={e=>{setPrompt(e.target.value);setPendingId("");}}/>
   <div className="flex flex-wrap gap-2">
    <OsButton variant="ghost" disabled={busy} onClick={()=>{setPendingId("");setPrompt("Use the onboarding guide in your agent pack. Confirm my role, introduce the workspace, suggest one read-only exercise and ask what I want to learn next. Do not change any business records.");}}>Start onboarding</OsButton>
    <OsButton disabled={busy||!prompt.trim()||!history.isSuccess} onClick={()=>void send("ask",pendingId||crypto.randomUUID())}>Queue question</OsButton>
    <OsButton variant="ghost" onClick={()=>void history.refetch()}>Refresh</OsButton>
   </div>
   <p className="text-muted-foreground">In your agent app, ask it to refresh discovery, check read_ask_inbox and answer each question using reply_ask_turn. Each question is independent. Include any context needed.</p>
   {history.isError&&<p role="alert">Could not load your questions. Refresh before continuing.</p>}
   {history.data?.map(t=><article className="rounded-lg border p-3 space-y-2 break-words" key={t.id}>
     <p className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()} · {t.status}</p>
     <p className="whitespace-pre-wrap font-medium">{t.prompt}</p>
     {t.reply&&<p className="whitespace-pre-wrap border-t pt-2">{t.reply}</p>}
     {t.status==="Waiting for agent"&&<OsButton variant="ghost" disabled={busy} onClick={()=>void send("cancel",t.id)}>Cancel question</OsButton>}
   </article>)}
 </div>;
}
