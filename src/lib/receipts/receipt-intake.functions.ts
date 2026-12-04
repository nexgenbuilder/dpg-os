import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
export const extractReceiptFn=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((d)=>z.object({mime:z.enum(["image/jpeg","image/png","image/webp","application/pdf"]),base64:z.string().min(16).max(5592410).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict().parse(d)).handler(async({data,context})=>{
 const {extractReceipt}=await import("./receipt-intake.server");
 return extractReceipt(context.supabase,context.userId,data);
});
