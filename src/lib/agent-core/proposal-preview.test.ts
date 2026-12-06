import {describe,it,expect} from "vitest";
import {previewSavedProposal,type ProposalPreviewSource} from "./proposal-preview";
const source=()=>({
 source_fingerprint:"a".repeat(32),estimate_id:"estimate",version:{id:"version",version_number:2,status:"DRAFT",proposal_branding:null,selling_price:2000,projected_cost:1200,projected_profit:800,projected_margin:40,projected_markup:66.67},
 scopes:[{id:"s",name:"Patio",quantity:100,unit_code:"SQFT",execution_method:"SELF_PERFORM",commercial_class:"BASE",is_selected:false,customer_description:"Install patio."}],
 lines:[{id:"line",scope_id:"s",line_type:"MATERIAL",responsibility:"DPG",description:"PRIVATE VENDOR SECRET",quantity:100,unit_code:"SQFT",unit_cost:12,crew_size:1,duration:1,waste_factor:0,burden_factor:0,markup_percent:0,allowance_amount:0,selected_actual_cost:null,basis:"VERIFIED",basis_source_ref:"private-source",rate_snapshot:{vendor_rate_id:"private-rate"}}],
 factors:[],estimate:{estimate_code:"DEMO-E",name:"Patio",contact:{first_name:"Demo",last_name:"Client"},property:{address:"Demo property"}},branding:{company_name:"DPG"},blocking_questions:0,customer_linked:true,property_linked:true,as_of:"2026-12-05T22:00:00Z"
} as unknown as ProposalPreviewSource);
describe("Saved proposal preview",()=>{
 it("reuses the engine, reconciles the exact quote and omits structured internal costs",()=>{
  const r=previewSavedProposal(source());expect(r.status).toBe("draft_preview");expect(r.proposal?.totalPresentedPrice).toBe(2000);
  expect(r).toMatchObject({approved:false,saved:false,sent:false,final_pdf_created:false});
  for(const v of ["PRIVATE VENDOR SECRET","private-source","private-rate","projected_cost","unit_cost","marginPercent","markupPercent","rate_snapshot"])expect(JSON.stringify(r.proposal)).not.toContain(v);
 });
 it("withholds proposal if saved totals drift or pricing questions remain",()=>{const a=source();a.version.projected_cost=1100;expect(previewSavedProposal(a).proposal).toBeNull();const b=source();b.blocking_questions=1;expect(previewSavedProposal(b).proposal).toBeNull();});
 it("does not pass raw allowance details to the external presentation",()=>{const a=source();Object.assign(a.lines[0]!,{line_type:"ALLOWANCE",allowance_amount:1200,unit_cost:0,description:"PRIVATE ALLOWANCE"});const r=previewSavedProposal(a);expect(r.proposal?.allowances).toEqual([]);expect(JSON.stringify(r.proposal)).not.toContain("PRIVATE ALLOWANCE");expect(r.review.warnings.some(x=>x.includes("Allowances require"))).toBe(true);});
});
