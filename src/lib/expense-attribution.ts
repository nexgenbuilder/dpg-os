import type {BusinessOperationContext} from "./agent-core/context.server";
import {readCompleteRows} from "./agent-core/complete-rows";
type Db=BusinessOperationContext["supabase"];
export async function loadExpenseProjects(db:Db){
 return readCompleteRows((from,to)=>db.from("projects").select("id,name,project_code,status",{count:"exact"}).order("name").order("id").range(from,to));
}
export async function assignExpenseProject(db:Db,expenseId:string,expectedProject:string|null,nextProject:string|null){
 const auth=await db.auth.getUser();
 if(auth.error||!auth.data.user)throw Error("Sign in again.");
 const [profile,permission]=await Promise.all([db.from("profiles").select("is_active").eq("id",auth.data.user.id).maybeSingle(),db.rpc("can_write",{_module:"finance"})]);
 if(profile.error||permission.error||profile.data?.is_active!==true||permission.data!==true)throw Error("Active finance permission required.");
 if(nextProject!==null){const r=await db.from("projects").select("id").eq("id",nextProject).maybeSingle();if(r.error||!r.data)throw Error("Selected project unavailable.");}
 if(expectedProject===nextProject)throw Error("Select a different project or company expense.");
 let query=db.from("expenses").update({project_id:nextProject}).eq("id",expenseId);
 query=expectedProject===null?query.is("project_id",null):query.eq("project_id",expectedProject);
 const result=await query.select("id").maybeSingle();
 if(result.error||!result.data)throw Error("Expense attribution changed or permission was denied. Refresh before retrying.");
 return result.data.id;
}
