import {buildEstimateInput,type ScopeRow,type FactorAppRow} from "../estimating/input";
import type {EstimateCostLineRow} from "../estimating/data";
import {calcEstimate} from "../estimating/calc";
import {buildProposal} from "../estimating/proposal";
import {buildProposalMeta} from "../estimating/proposal-meta";
import {proposalReviewGate,type ProposalReviewTotals} from "./proposal-preview-gate";

export type ProposalPreviewSource={
 source_fingerprint:string;estimate_id:string;
 version:ProposalReviewTotals&{id:string;version_number:number;status:string;proposal_branding:Record<string,unknown>|null};
 scopes:(ScopeRow&{customer_description:string|null})[];lines:EstimateCostLineRow[];factors:FactorAppRow[];
 estimate:Record<string,unknown>;branding:Record<string,unknown>;blocking_questions:number;
 customer_linked:boolean;property_linked:boolean;as_of:string;
};
export function previewSavedProposal(source:ProposalPreviewSource){
 const input=buildEstimateInput(source.scopes,source.lines,source.factors,Number(source.version.selling_price));
 const r=calcEstimate(input);
 const calculated={selling_price:r.sellingPrice,projected_cost:r.projectedCost,projected_profit:r.projectedProfit,projected_margin:r.marginPercent,projected_markup:r.markupPercent};
 const branding=source.version.proposal_branding??source.branding;
 const review=proposalReviewGate({status:source.version.status,scopes:source.scopes,lines:source.lines,blocking_questions:source.blocking_questions,saved:source.version,calculated,customer_linked:source.customer_linked,property_linked:source.property_linked,branding});
 const common={version_id:source.version.id,source_fingerprint:source.source_fingerprint,as_of:source.as_of,approved:false,saved:false,sent:false,final_pdf_created:false,review_required:true,portal_path:"/os/proposal/"+source.version.id};
 if(!review.can_preview)return {...common,status:"blocked",review,proposal:null};
 // No raw line descriptions or internal allowance amounts are exposed by the
 // external draft preview. The existing portal handles customer allowance review.
 const meta=buildProposalMeta({version:source.version,estimate:source.estimate,lines:[],
 descriptions:Object.fromEntries(source.scopes.map(s=>[s.id,s.customer_description??""])),catalogBranding:branding,date:new Date(source.as_of)});
 const proposal=buildProposal(input,meta);
 if(!Number.isFinite(proposal.totalPresentedPrice)||Math.round(proposal.totalPresentedPrice*100)!==Math.round(r.sellingPrice*100)||
   [...proposal.baseScopes,...proposal.options,...proposal.alternates].some(s=>!Number.isFinite(s.price)||s.price<0))return {...common,status:"blocked",review:{...review,can_preview:false,blockers:[...review.blockers,"Customer scope prices failed reconciliation."]},proposal:null};
 if(source.lines.some(l=>l.line_type==="ALLOWANCE"))review.warnings.push("Allowances require explicit customer-facing review in Proposal Studio; internal allowance line amounts and descriptions are omitted here.");
 return {...common,status:"draft_preview",review,proposal,note:"Internal review only. Customer-facing fields are structurally selected; saved free text still needs human review. No final PDF, approval, storage or delivery."};
}
