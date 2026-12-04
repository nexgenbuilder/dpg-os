import {createClient} from "@supabase/supabase-js";
import {expect,it} from "vitest";
import type {Database} from "../integrations/supabase/types";
import {loadAllocationBrief,loadConstructionPortfolio} from "./construction-brief-data";
import {EXECUTIVE_TOOLS} from "./agent-core/executive-pack";

const project="00000000-0000-4000-8000-000000000001";
const now=new Date("2026-12-03T20:00:00Z");
const p={id:project,name:"Patio",project_code:"P-1",status:"ACTIVE",current_phase:"Paving",progress:20,target_completion:"2026-12-02",actual_completion:null,project_manager_id:null};
const makeRows=()=>Array.from({length:201},(_,i)=>({id:"material-"+i,project_id:project,name:"Paver "+i,scope_name:"Patio",unit_code:"SQFT",responsibility:"DPG",quantity_required:10,quantity_allocated:i===200?0:10,quantity_consumed:0,unit_cost:5,is_archived:false,reconciled_to_id:null}));
function fixture(fail=false){
  const requests:Request[]=[];
  const fetch=async(input:RequestInfo|URL,init?:RequestInit)=>{
    const req=new Request(input,init),url=new URL(req.url);requests.push(req);
    expect(req.method).toBe("GET");
    const table=url.pathname.split("/").at(-1);
    if(fail&&table==="project_materials")return Response.json({code:"42P01",message:"relation missing"},{status:400});
    const rows=table==="projects"?[p]:table==="project_materials"?makeRows():[];
    if(table==="project_materials"){
      expect(url.searchParams.get("is_archived")).toBe("eq.false");
      expect(url.searchParams.get("reconciled_to_id")).toBe("is.null");
      expect(url.searchParams.get("project_id")).toContain(project);
    }
    const offset=Number(url.searchParams.get("offset")??0),limit=Number(url.searchParams.get("limit")??200);
    const page=rows.slice(offset,offset+limit);
    return Response.json(page,{headers:{"content-range":page.length?offset+"-"+(offset+page.length-1)+"/"+rows.length:"*/"+rows.length}});
  };
  return {db:createClient<Database>("https://fixture.invalid","fixture",{global:{fetch},auth:{persistSession:false,autoRefreshToken:false}}),requests};
}
it("counts an allocation gap on the second page and uses only the current ledger",async()=>{
  const {db,requests}=fixture();
  expect(await loadAllocationBrief(db,project)).toMatchObject({active:201,needsAllocation:1,dpgNeedsAllocation:1,shortages:[{id:"material-200",remaining:10}]});
  expect(requests).toHaveLength(2);
  expect(requests.every(r=>new URL(r.url).pathname.endsWith("/project_materials"))).toBe(true);
});
it("reports complete portfolio totals, with the executive external allowlist unchanged",async()=>{
  expect(await loadConstructionPortfolio(fixture().db,now)).toMatchObject({projectCount:1,passedTargets:1,dpgMaterialShortages:1,projectsWithFlags:1});
  expect(EXECUTIVE_TOOLS.map(t=>t.name)).not.toContain("construction_brief");
});
it("fails instead of reporting zero gaps when the material schema is unavailable",async()=>{
  await expect(loadAllocationBrief(fixture(true).db,project)).rejects.toThrow();
  await expect(loadConstructionPortfolio(fixture(true).db,now)).rejects.toThrow();
});
