import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {receiptSchema} from "./receipt-review";
export const postReviewedReceiptFn=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((d)=>z.object({id:z.string().uuid(),mime:z.enum(["image/jpeg","image/png","image/webp","application/pdf"]),base64:z.string().min(16).max(5592410).regex(/^[A-Za-z0-9+/]+={0,2}$/),review:receiptSchema,projectId:z.string().uuid().nullable(),category:z.string().min(1).max(100),duplicateAcknowledged:z.boolean(),split:z.object({assignments:z.array(z.object({line:z.number().int().min(0).max(199),project_id:z.string().uuid().nullable()}).strict()).min(1).max(200),draftRevision:z.number().int().positive()}).strict().optional()}).strict().parse(d)).handler(async({data,context})=>{
 const {postReviewedReceipt}=await import("./receipt-post.server");
 return postReviewedReceipt(context.supabase,context.userId,data);
});

export const retainDraftOriginalFn=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(d=>z.object({id:z.string().uuid(),revision:z.number().int().positive(),mime:z.enum(["image/jpeg","image/png","image/webp","application/pdf"]),base64:z.string().min(16).max(5592410).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict().parse(d)).handler(async({data,context})=>{
 const {retainSavedDraftOriginal}=await import("./receipt-original.server");
 return retainSavedDraftOriginal(context.supabase,context.userId,data);
});

export const queueReceiptOriginalFn=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(d=>z.object({id:z.string().uuid(),mime:z.enum(["image/jpeg","image/png","image/webp","application/pdf"]),base64:z.string().min(16).max(5592410).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict().parse(d)).handler(async({data,context})=>{
 const {queueReceiptOriginal}=await import("./receipt-original.server");
 return queueReceiptOriginal(context.supabase,context.userId,data);
});
