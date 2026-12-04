import type {RecordRef} from "./communication-intelligence";
export const CORRESPONDENCE_PURPOSES=["proposal_follow_up","project_update","payment_reminder","general_response"] as const;
export type CorrespondencePurpose=typeof CORRESPONDENCE_PURPOSES[number];
export type DraftFields={to:string;cc:string;subject:string;body:string};
export function validateDraft(fields:DraftFields){
 const to=fields.to.trim(),cc=fields.cc.trim(),subject=fields.subject.trim(),body=fields.body.trim();
 const email=(s:string)=>s.length<=254&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s);
 if(!email(to)||cc&&!email(cc)||cc&&cc.toLowerCase()===to.toLowerCase())throw Error("Enter one valid To address and, optionally, a different CC address.");
 if(!subject||subject.length>240||/[\r\n]/.test(subject)||!body||body.length>12000)throw Error("Enter a single-line subject (up to 240 characters) and a message (up to 12,000 characters).");
 return {to,cc,subject,body};
}
export function correspondenceStarter(target:RecordRef,purpose:CorrespondencePurpose){
 const variants={
 proposal_follow_up:{subject:"Following up on your outdoor living proposal",body:"Hello,\n\nI wanted to follow up on your outdoor living project and see whether you have any questions about the proposal or scope. We would be happy to review the details with you.\n\nPlease let us know what you would like to discuss.\n\nDPG Outdoor Living",checks:["Confirm the correct proposal version and whether it was actually delivered.","Confirm any quoted prices or attachments in Proposal Studio."]},
 project_update:{subject:"Your outdoor living project update",body:"Hello,\n\nWe wanted to share an update on your outdoor living project and discuss the next steps. Please let us know if you have any questions or would like to review the upcoming work with our team.\n\nDPG Outdoor Living",checks:["Confirm customer-facing progress with the project manager.","Confirm dates, inspections, material delivery and any change orders before promising them."]},
 payment_reminder:{subject:"Checking in on your project invoice",body:"Hello,\n\nWe are checking in regarding your project invoice. If you need a copy or would like to discuss payment details, please let us know.\n\nThank you,\nDPG Outdoor Living",checks:["Confirm the exact issued invoice and current remaining balance with Accounting.","Do not claim an invoice is overdue, unpaid or attached without verification."]},
 general_response:{subject:"Regarding your outdoor living project",body:"Hello,\n\nThank you for getting in touch with DPG Outdoor Living. We would be glad to review your questions and discuss the next steps with you.\n\nDPG Outdoor Living",checks:["Confirm the actual customer question and intended response."]}
 }[purpose];
 if(!variants)throw Error("Choose a correspondence purpose.");
 return {target,purpose,...variants,checks:[...variants.checks,"Confirm To and CC, remove internal-only details and review the final message."]};
}
