import {describe,it,expect} from "vitest";
import {X509Certificate} from "node:crypto";
import {hostedSupabaseTls,verifiedSupabaseRoot,SUPABASE_ROOT_FINGERPRINT} from "./supabase-root-ca.server";

describe("Hosted Supabase verified TLS",()=>{
 it("pins a self-signed CA with the reviewed fingerprint",()=>{
   const cert=new X509Certificate(verifiedSupabaseRoot());
   expect(cert.ca).toBe(true);
   expect(cert.fingerprint256).toBe(SUPABASE_ROOT_FINGERPRINT);
   expect(cert.verify(cert.publicKey)).toBe(true);
 });
 it.each(["aws-0-us-east-1.pooler.supabase.com","db.zrzjeplqybjkqswlkirk.supabase.co"])("verifies the exact managed endpoint %s",hostname=>{
   expect(hostedSupabaseTls(hostname)).toEqual({rejectUnauthorized:true,ca:verifiedSupabaseRoot(),servername:hostname});
 });
 it.each(["localhost","aws-0-us-east-1.pooler.supabase.com.example.invalid"])("does not extend trust to %s",hostname=>{
   expect(hostedSupabaseTls(hostname)).toEqual({rejectUnauthorized:true});
 });
});
