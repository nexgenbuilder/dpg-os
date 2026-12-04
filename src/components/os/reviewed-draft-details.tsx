import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {useOsSession} from "@/lib/os-session";
export function ReviewedDraftDetails({id}:{id:string}){
 const {data:session}=useOsSession();
 const q=useQuery({queryKey:["os-communications","draft-review",session?.userId,id],enabled:!!session?.userId,queryFn:async()=>{
  const r=await supabase.from("communication_draft_reviews").select("recipient_to,recipient_cc,subject,body,reviewed_at").eq("communication_id",id).maybeSingle();
  if(r.error)throw Error("Reviewed draft details unavailable.");
  return r.data;
 },retry:false});
 if(q.isLoading)return <p className="mt-3 text-xs text-muted-foreground">Loading reviewed draft…</p>;
 if(q.error)return <p role="alert" className="mt-3 text-xs text-muted-foreground">{q.error.message}</p>;
 if(!q.data)return <p className="mt-3 text-xs text-muted-foreground">No recipient snapshot visible. Legacy drafts may not have one; snapshots are restricted to the author and owner.</p>;
 const r=q.data;
 return <section className="mt-4 space-y-2 rounded-lg border p-3 text-sm">
  <p className="font-medium">Saved reviewed version — unsent</p>
  <p className="break-all">To: {r.recipient_to}</p>{r.recipient_cc&&<p className="break-all">CC: {r.recipient_cc}</p>}
  <p className="font-medium break-words">{r.subject}</p><p className="whitespace-pre-wrap break-words">{r.body}</p>
  <p className="text-xs text-muted-foreground">Reviewed snapshot recorded {new Date(r.reviewed_at).toLocaleString()}. Not a provider delivery record.</p>
 </section>;
}
