/**
 * Provider-independent employee capability policy. This narrows existing RLS; it
 * does not grant database permissions, external credentials or record access.
 * Planned operation names are reserved for pending sprint integration and are
 * unavailable unless the operation AND its metadata exist in the registry.
 */
import {OPERATION_METADATA} from "./metadata";
export const EMPLOYEE_ROLES=["owner_admin","business_development","sales_rep","project_manager","accounting","estimator","field"] as const;
export type EmployeeRole=typeof EMPLOYEE_ROLES[number];
type Pack={title:string;focus:string;operations:readonly string[];examples:readonly string[]};
const personal=["my_work_summary","my_communication_brief"] as const;
const crm=["sales_pipeline","find_or_check_customer","find_communication_records","communication_history","follow_up_gaps","prepare_correspondence","proposal_status"] as const;
const estimating=["review_estimate","find_vendor_prices","find_trade_rates","search_bid_documents","what_if_estimate","preview_selected_rate","proposal_status"] as const;
const construction=["project_overview","project_financials","material_needs","construction_brief","preview_project_target","preview_change_impact","find_subcontractor_candidates","project_field_reports"] as const;
const customerWrites=["create_customer","create_opportunity","start_bid","log_communication","create_task"] as const;
const estimateWrites=["change_draft_scope","add_cost_line","add_open_question","generate_proposal_pdf"] as const;
const finance=["project_financials","financial_exception_review","financial_period_report"] as const;
export const EMPLOYEE_PACKS:Record<EmployeeRole,Pack>={
 owner_admin:{title:"Executive oversight",focus:"Company performance, operational decisions and reviewed changes.",operations:["read_ask_inbox","reply_ask_turn","read_cost_workspace","propose_cost_mapping","search_purchase_evidence","read_receipt_command","search_expenses","read_posted_receipt","read_project_labor_budget","preview_workforce_hours","preview_site_schedule","preview_workforce_schedule","read_workforce_period","preview_customer_proposal","preview_estimate_revision_edits","apply_estimate_revision_edits","read_estimate_revision_context","create_estimate_revision","find_estimate_rates","preview_estimate_bundle","create_estimate_bundle","search_workspace","read_operational_priorities","read_project_context","create_task_batch","create_invoice_bundle","read_customer_workspace","read_project_workspace","read_invoice_workspace","read_estimate_workspace","read_material_workspace","read_payroll_workspace","read_task_workspace","create_invoice_draft","create_bid_draft",...personal,...crm,...estimating,...construction,...finance,...customerWrites,...estimateWrites,"business_snapshot","customer_history","team_workload","update_record_status","find_media","update_media"],examples:["How is the company performing?","Which projects or accounts need attention?","Review the current sales pipeline."]},
 business_development:{title:"Business development",focus:"Prospecting, relationships, opportunities and reviewed follow-ups.",operations:[...personal,...crm,...customerWrites,"find_media"],examples:["Which opportunities need follow-up?","Check whether this customer already exists.","Prepare a new opportunity for review."]},
 sales_rep:{title:"Sales and customer relationships",focus:"Customer conversations, proposals and pipeline follow-through.",operations:[...personal,...crm,...customerWrites,"find_media"],examples:["Which proposals need follow-up?","Find an existing customer.","Prepare a follow-up task."]},
 project_manager:{title:"Construction management",focus:"Project progress, budgets, scheduling, field coordination and material planning.",operations:[...personal,...construction,...estimating,...estimateWrites,"start_bid","find_or_check_customer","find_communication_records","communication_history","prepare_correspondence","log_communication","create_task","team_workload","find_media"],examples:["Review this project's cost budget.","Which materials does this job need?","Review construction deadlines and outstanding work."]},
 accounting:{title:"Accounting and office operations",focus:"Receivables, project costs, expense evidence and administrative follow-through.",operations:[...personal,...finance,"find_communication_records","communication_history","prepare_correspondence","create_task","log_communication"],examples:["Review this project's recorded costs.","What are my outstanding tasks?","Prepare a payment follow-up for review."]},
 estimator:{title:"Design and estimating",focus:"Scope, verified rates, bid scenarios and proposal preparation.",operations:[...personal,...estimating,...estimateWrites,"start_bid","find_or_check_customer","find_communication_records","communication_history","prepare_correspondence","create_task","log_communication","find_media"],examples:["Review the estimate and unpriced scopes.","Find saved vendor and labor rates.","Compare an estimate scenario."]},
 field:{title:"Field operations",focus:"Personal assigned work and communication context. Broader project access requires explicit role review.",operations:[...personal],examples:["What work is assigned to me?","Which of my tasks are overdue?","What should I review before my next assignment?"]},
};
export function recognizedRoles(roles:readonly string[]|undefined):EmployeeRole[]{
 return EMPLOYEE_ROLES.filter(role=>roles?.includes(role));
}
export function allowedEmployeeOperations(roles:readonly string[]|undefined):string[]{
 return [...new Set(recognizedRoles(roles).flatMap(r=>EMPLOYEE_PACKS[r].operations))].filter(n=>Object.prototype.hasOwnProperty.call(OPERATION_METADATA,n)).sort();
}
export function hasEmployeeOperation(roles:readonly string[]|undefined,name:string){
 return allowedEmployeeOperations(roles).includes(name);
}
export function employeeCapabilityNote(roles:readonly string[]){
 const packs=recognizedRoles(roles);
 return "EMPLOYEE CAPABILITY POLICY: "+(packs.length?packs.map(p=>EMPLOYEE_PACKS[p].title).join("; "):"No approved employee capability pack.")+" Available registered operations: "+(allowedEmployeeOperations(roles).join(", ")||"none")+". Use only provided tools. If an operation is unavailable, state that limitation; never fabricate results or use another person's role. All writes still require the existing approval path. Personal work is assigned to the current employee only.";
}
