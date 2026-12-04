import {createClient} from "@supabase/supabase-js";
import {expect,it} from "vitest";
import type {Database} from "../integrations/supabase/types";
import {loadFinancialPeriod} from "./financial-period-data";
const actor="00000000-0000-4000-8000-000000000001";
const period={start:"2026-12-01",end:"2026-12-03"};
const now=new Date("2026-12-03T20:00:00Z");
function fixture(options:{active?:boolean;allowed?:boolean;failSecondPage?:boolean}={}){
 const tables:string[]=[];
 const fetch=async(input:RequestInfo|URL,init?:RequestInit)=>{
  const req=new Request(input,init),url=new URL(req.url),table=url.pathname.split("/").at(-1)!;
  tables.push(table);
  if(table==="can_write"){expect(req.method).toBe("POST");return Response.json(options.allowed!==false);}
  expect(req.method).toBe("GET");
  if(table==="profiles"){expect(url.searchParams.get("id")).toBe("eq."+actor);return Response.json({is_active:options.active!==false});}
  const rows=table==="expenses"||table==="expense_project_cost_rows"?Array.from({length:201},(_,i)=>({id:String(i),expense_id:String(i),allocation_revision:0,vendor:"Fixture",project_id:null,category:"Materials",expense_date:"2026-12-03",amount:1,receipt_url:null})):[];
  const offset=Number(url.searchParams.get("offset")??0),limit=Number(url.searchParams.get("limit")??200);
  if(table==="expenses"&&offset>=200&&options.failSecondPage)return Response.json({code:"XX000",message:"read failed"},{status:500});
  const page=rows.slice(offset,offset+limit);
  return Response.json(page,{headers:{"content-range":page.length?offset+"-"+(offset+page.length-1)+"/"+rows.length:"*/"+rows.length}});
 };
 return {db:createClient<Database>("https://fixture.invalid","fixture",{global:{fetch},auth:{persistSession:false,autoRefreshToken:false}}),tables};
}
it("uses the verified request context and includes page two",async()=>{
 const f=fixture();
 const r=await loadFinancialPeriod(f.db,period,now,actor);
 expect(r.current).toMatchObject({recordedExpenses:201,expenseCount:201});
 expect(f.tables.filter(t=>t==="expenses")).toHaveLength(2);
 expect(f.tables).not.toContain("user");
});
it("rejects inactive and unauthorized employees before querying financial records",async()=>{
 for(const options of [{active:false},{allowed:false}]){
  const f=fixture(options);
  await expect(loadFinancialPeriod(f.db,period,now,actor)).rejects.toThrow("Active finance");
  expect(f.tables).not.toContain("expenses");
 }
});
it("fails closed when a later financial page cannot be retrieved",async()=>{
 const f=fixture({failSecondPage:true});
 await expect(loadFinancialPeriod(f.db,period,now,actor)).rejects.toThrow();
});
