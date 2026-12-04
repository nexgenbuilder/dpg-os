import type {BusinessOperationContext} from "./context.server";
import {hasEmployeeOperation} from "./employee-packs";
/** Recheck role and activation at invocation, not just at model tool discovery. */
export async function assertEmployeeOperation(ctx:BusinessOperationContext,name:string){
 if(!ctx.userId||!hasEmployeeOperation(ctx.roles,name))throw Error("Operation unavailable for your employee capability pack.");
 const [profile,roles]=await Promise.all([
  ctx.supabase.from("profiles").select("is_active").eq("id",ctx.userId).maybeSingle(),
  ctx.supabase.from("user_roles").select("role").eq("user_id",ctx.userId)
 ]);
 if(profile.error||roles.error||profile.data?.is_active!==true)throw Error("Employee permissions could not be verified.");
 if(!hasEmployeeOperation((roles.data??[]).map(r=>String(r.role)),name))throw Error("Your employee permissions changed. Start a new request.");
}
