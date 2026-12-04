import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {useCanWrite} from "@/lib/os-permissions";
import {useOsSession} from "@/lib/os-session";
import {assignExpenseProject,loadExpenseProjects} from "@/lib/expense-attribution";
import {OsActionButton} from "./os-actions";
import {OsDialog,OsSelect,OsButton} from "./os-form";
export function ExpenseProjectAssignment({expenseId,currentProject}:{expenseId:string;currentProject:string|null}){
 const {data:session}=useOsSession(),permission=useCanWrite("finance"),qc=useQueryClient();
 const [open,setOpen]=useState(false),[expected,setExpected]=useState(currentProject),[selection,setSelection]=useState(currentProject??"company");
 const projects=useQuery({queryKey:["expense-projects",session?.userId],enabled:open&&!!session?.userId&&permission.data===true,queryFn:()=>loadExpenseProjects(supabase)});
 const save=useMutation({mutationFn:()=>assignExpenseProject(supabase,expenseId,expected,selection==="company"?null:selection),onSuccess:()=>{setOpen(false);for(const key of ["os-financials","os-financial-record","os-project","os-projects","os-reports","os-command-center","os-accounting-workspace"])void qc.invalidateQueries({queryKey:[key]});}});
 if(permission.data!==true)return null;
 return <><OsActionButton action="edit" onClick={()=>{save.reset();setExpected(currentProject);setSelection(currentProject??"company");setOpen(true);}}>Assign project</OsActionButton>
 {open&&<OsDialog title="Confirm expense attribution" onClose={()=>{if(!save.isPending)setOpen(false);}}>
 <p className="mb-3 text-sm text-muted-foreground">Changing attribution changes project cost reporting. The original expense amount is unchanged.</p>
 <OsSelect label="Project or company expense" value={selection} disabled={save.isPending||projects.isLoading||!!projects.error} onChange={e=>setSelection(e.target.value)}><option value="company">Company expense (no project)</option>{projects.data?.map(p=><option key={p.id} value={p.id}>{p.project_code} · {p.name} ({p.status})</option>)}</OsSelect>
 {projects.error&&<p role="alert">Could not load projects.</p>}{save.error&&<p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
 <div className="mt-4 flex gap-2"><OsButton disabled={save.isPending||!projects.data||(selection==="company"?null:selection)===expected||selection!=="company"&&!projects.data.some(p=>p.id===selection)} onClick={()=>save.mutate()}>{save.isPending?"Saving…":"Confirm attribution"}</OsButton><OsButton variant="ghost" disabled={save.isPending} onClick={()=>setOpen(false)}>Cancel</OsButton></div>
 </OsDialog>}</>;
}
