import type {BusinessOperationContext} from "./agent-core/context.server";
type Db=BusinessOperationContext["supabase"];
/** The optional ID must come only from a server-verified BusinessOperationContext,
 * never from a tool input. Browser callers authenticate through getUser(). RLS
 * and can_write still execute under the request's own credentials. */
export async function requireFinanceEmployee(db:Db,verifiedEmployeeId?:string){
 let id=verifiedEmployeeId;
 if(!id){const user=await db.auth.getUser();if(user.error||!user.data.user)throw Error("Sign in again.");id=user.data.user.id;}
 const [profile,allowed]=await Promise.all([db.from("profiles").select("is_active").eq("id",id).maybeSingle(),db.rpc("can_write",{_module:"finance"})]);
 if(profile.error||allowed.error||profile.data?.is_active!==true||allowed.data!==true)throw Error("Active finance management permission required.");
}
