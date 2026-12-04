import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
export const extractReceiptFn=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((d)=>z.object({mime:z.enum(["image/jpeg","image/png","image/webp","application/pdf"]),base64:z.string().min(16).max(5592410).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict().parse(d)).handler(async({data,context})=>{
 const {extractReceipt}=await import("./receipt-intake.server");
 return extractReceipt(context.supabase,context.userId,data);
});

export const recognizeSavedReceiptFn=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(d=>z.object({id:z.string().uuid(),revision:z.number().int().positive()}).strict().parse(d)).handler(async({data,context})=>{
 const {recognizeSavedReceipt}=await import("./receipt-batch-recognition.server");
 return recognizeSavedReceipt(context.supabase,context.userId,data);
});
