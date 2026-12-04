import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateDurableConsent, isDurableLeaseCurrent, MAX_ACCESS_LEASE_MS, type DurableConsent, type DurableConnection, type CurrentEmployee } from "../../src/lib/agent-core/durable-authorization.ts";
const now=1_800_000_000_000;
const consent:DurableConsent={connectionId:"agent",employeeId:"employee",securityRevision:1,scopes:["crm.read","work.read"],grantedAt:now-365*86400000,revokedAt:null};
const connection:DurableConnection={id:"agent",employeeId:"employee",revision:1,status:"active",scopes:["crm.read","work.read","finance.read"]};
const employee:CurrentEmployee={userId:"employee",active:true,enrolled:true,allowedScopes:["work.read","finance.read"]};
test("year-old consent issues a fresh short lease with only shared permissions",()=>{
 const lease=evaluateDurableConsent(consent,connection,employee,now)!;
 assert.deepEqual(lease.scopes,["work.read"]);
 assert.equal(lease.expiresAt,now+MAX_ACCESS_LEASE_MS);
 assert.ok(isDurableLeaseCurrent(lease,consent,connection,employee,now+100));
 assert.ok(evaluateDurableConsent(consent,connection,employee,now+365*86400000));
});
test("disconnect, suspension, scope removal, identity mismatch, offboarding and security revision invalidate consent",()=>{
 const lease=evaluateDurableConsent(consent,connection,employee,now)!;
 const variants:[DurableConsent,DurableConnection,CurrentEmployee][]=[
  [{...consent,revokedAt:now},connection,employee],
  [consent,{...connection,status:"revoked"},employee],
  [consent,{...connection,status:"suspended"},employee],
  [consent,{...connection,revision:2},employee],
  [consent,{...connection,id:"other"},employee],
  [consent,connection,{...employee,userId:"other"}],
  [consent,connection,{...employee,active:false}],
  [consent,connection,{...employee,enrolled:false}],
  [consent,connection,{...employee,allowedScopes:["finance.read"]}],
 ];
 for(const [g,c,e] of variants){assert.equal(evaluateDurableConsent(g,c,e,now+1),null);assert.equal(isDurableLeaseCurrent(lease,g,c,e,now+1),false);}
});
test("lease expiry, scope escalation and malformed timing fail closed",()=>{
 const lease=evaluateDurableConsent(consent,connection,employee,now)!;
 assert.equal(isDurableLeaseCurrent(lease,consent,connection,employee,lease.expiresAt),false);
 assert.equal(isDurableLeaseCurrent({...lease,scopes:["finance.read"]},consent,connection,employee,now),false);
 assert.equal(isDurableLeaseCurrent({...lease,expiresAt:lease.expiresAt+1},consent,connection,employee,now),false);
 assert.equal(evaluateDurableConsent({...consent,grantedAt:now+1},connection,employee,now),null);
 assert.equal(evaluateDurableConsent(consent,connection,employee,NaN),null);
});
