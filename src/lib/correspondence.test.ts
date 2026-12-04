import {expect,it} from "vitest";
import {validateDraft,correspondenceStarter} from "./correspondence";
const draft={to:"client@example.com",cc:"office@example.com",subject:" Project update ",body:" Hello "};
it("validates and normalizes exact reviewed recipients and message",()=>{
 expect(validateDraft(draft)).toEqual({...draft,subject:"Project update",body:"Hello"});
 expect(()=>validateDraft({...draft,to:"one@example.com,two@example.com"})).toThrow();
 expect(()=>validateDraft({...draft,cc:"CLIENT@example.com"})).toThrow();
 expect(()=>validateDraft({...draft,subject:"Hello\nBcc: other@example.com"})).toThrow();
});
it("keeps proposal and payment starters free of invented delivery and balance claims",()=>{
 const target={type:"project" as const,id:"p",label:"Patio"};
 const p=correspondenceStarter(target,"payment_reminder");
 expect(p.checks.join(" ")).toContain("remaining balance");
 expect(p.body).not.toMatch(/overdue|\$|attached/i);
 expect(correspondenceStarter(target,"proposal_follow_up").body).not.toMatch(/attached|sent on/i);
});
