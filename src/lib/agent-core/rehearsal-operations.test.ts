import {describe,it,expect,vi} from "vitest";
import {createAgentCredential} from "./credentials.server";
import {rehearsalOperations,REHEARSAL_READ_NAMES,REHEARSAL_DRAFT_NAMES} from "./rehearsal-operations.server";
import {discoverGrantedReads,discoverGrantedDrafts,executeGrantedDraft,executeGrantedRead} from "./executor.server";
import {operationInputSchema} from "./tool-schema";
import type {MetadataSql} from "./persistence.server";
const base=["crm.read","projects.read","finance.read","work.read","estimating.read","materials.read","workforce.read"];
const full=[...base,"finance.draft","estimating.draft"];
describe("Operational rehearsal permissions",()=>{
 it("publishes valid schemas for each workspace and draft action",()=>{
  const key=createAgentCredential();
  const registry=rehearsalOperations({query:vi.fn()} as unknown as MetadataSql,key.token);
  expect(Object.keys(registry).sort()).toEqual([...REHEARSAL_READ_NAMES,...REHEARSAL_DRAFT_NAMES].sort());
  for(const op of Object.values(registry))expect(operationInputSchema(op.inputSchema).type).toBe("object");
  expect(discoverGrantedReads(registry,base)).toHaveLength(7);
  expect(discoverGrantedDrafts(registry,base)).toHaveLength(0);
  expect(discoverGrantedDrafts(registry,full)).toHaveLength(2);
 });
 it("writes only on the explicit draft path with authorized scopes",async()=>{
  const key=createAgentCredential();
  const query=vi.fn(async()=>[{payload:{id:"fixture",status:"DRAFT",total:2500}}]);
  const registry=rehearsalOperations({query} as unknown as MetadataSql,key.token);
  const grant={employeeId:"owner",connectionId:"connection",scopes:full};
  const input={record_id:"11111111-1111-4111-8111-111111111111",request_id:"fixture-0001",description:"Progress invoice",quantity:2,unit_price:1250};
  const audit=vi.fn(async()=>{});
  expect((await executeGrantedRead(registry,grant,"create_invoice_draft",input,audit)).status).toBe("rejected");
  expect((await executeGrantedDraft(registry,{...grant,scopes:base},"create_invoice_draft",input,audit)).status).toBe("rejected");
  expect(query).not.toHaveBeenCalled();
  expect((await executeGrantedDraft(registry,grant,"create_invoice_draft",input,audit)).status).toBe("completed");
  expect(query).toHaveBeenCalledTimes(1);
  expect(query).toHaveBeenCalledWith(expect.stringContaining("create_rehearsal_draft"),[key.credentialId,key.digest,"create_invoice_draft",JSON.stringify(input)]);
 });
 it("does not advertise or execute with malformed credentials",()=>{
  expect(rehearsalOperations({query:vi.fn()} as unknown as MetadataSql,"invalid")).toEqual({});
 });
});
