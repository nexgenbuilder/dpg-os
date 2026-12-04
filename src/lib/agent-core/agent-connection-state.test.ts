import {describe,it,expect} from "vitest";
import {connectionState} from "./agent-connection-state";
import type {AgentCenterConnection} from "./agent-center-contract";
const now=1800000000000;
const c:AgentCenterConnection={id:"x",label:"Agent",provider:"other",scopes:["work.read"],status:"active",expiresAt:now-1,delegationExpiresAt:null,firstSeenAt:now-1000000,credentialExpiresAt:null,durable:{consentCurrent:true,refreshAvailable:true,generation:12,accessExpiresAt:now-1}};
describe("durable connection status",()=>{
 it("keeps a verified renewable connection connected across routine access expiry",()=>{expect(connectionState(c,true,now,true)).toBe("Connected");});
 it("does not equate provisioning with first contact",()=>{expect(connectionState({...c,firstSeenAt:null},true,now,true)).toBe("Awaiting first contact");});
 it("distinguishes invalidation, disablement and disconnect",()=>{
  expect(connectionState({...c,durable:{...c.durable!,refreshAvailable:false}},true,now,true)).toBe("Reconnect required");
  expect(connectionState({...c,durable:{...c.durable!,consentCurrent:false}},true,now,true)).toBe("Reconnect required");
  expect(connectionState({...c,durable:{...c.durable!,employeeEligible:false}},true,now,true)).toBe("Employee access disabled");
  expect(connectionState(c,true,now,false)).toBe("Authorization paused");
  expect(connectionState({...c,status:"revoked"},true,now,true)).toBe("Disconnected");
  expect(connectionState({...c,status:"suspended"},true,now,true)).toBe("Suspended");
 });
 it("distinguishes OAuth gate and registration from manual connections",()=>{
  const oauth={...c,durable:{...c.durable!,transport:"oauth" as const,oauthRegistrationActive:true}};
  expect(connectionState(oauth,true,now,true,false)).toBe("Authorization paused");
  expect(connectionState(oauth,true,now,true,true)).toBe("Connected");
  expect(connectionState({...oauth,durable:{...oauth.durable,oauthRegistrationActive:false}},true,now,true,true)).toBe("Client registration unavailable");
  expect(connectionState(c,true,now,true,false)).toBe("Connected");
 });
 it("keeps finite pilot behavior",()=>{expect(connectionState({...c,durable:undefined},true,now,true)).toBe("Credential expired");});
});
