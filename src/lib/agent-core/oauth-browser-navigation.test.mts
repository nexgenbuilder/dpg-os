import {test} from "node:test";
import assert from "node:assert/strict";
import {parseOAuthSearch,pendingOAuthSignInSearch,validateOAuthCallback} from "./oauth-browser-navigation.ts";
const id="12345678-1234-1234-1234-123456789abc";
const redirect="https://client.invalid/callback?tenant=one&tag=a&tag=b";
const code="A".repeat(43);
const approved=redirect+"&state=original&code="+code;
test("only a validated pending ID crosses sign-in",()=>{
 assert.deepEqual(pendingOAuthSignInSearch("/os/agents",{oauth_request:id,returnTo:"https://evil.invalid"}),{oauth_request:id});
 for(const value of [null,{},[id],"https://evil.invalid",[id,id],id+"/",id+"&next=evil"])assert.deepEqual(parseOAuthSearch({oauth_request:value}),{});
 assert.deepEqual(pendingOAuthSignInSearch("/os/tasks",{oauth_request:id}),{});
});
test("allows exact registered redirect and correct outcome",()=>{
 assert.equal(validateOAuthCallback(approved,redirect,"approve"),approved);
 const denied=redirect+"&state=original&error=access_denied";
 assert.equal(validateOAuthCallback(denied,redirect,"deny"),denied);
 assert.equal(validateOAuthCallback(denied,redirect,"approve"),null);
});
test("rejects altered callback destinations and parameters",()=>{
 for(const value of [approved.replace("client.invalid","evil.invalid"),approved.replace("/callback","/other"),approved.replace("https:","http:"),approved.replace("tenant=one","tenant=two"),approved.replace("tag=a&tag=b","tag=a&tag=a"),approved+"&state=again",approved+"&next=https://evil.invalid",approved+"&error=access_denied",approved+"#fragment",approved.replace("state=original","state="),approved.replace(code,"short")])assert.equal(validateOAuthCallback(value,redirect,"approve"),null,value);
});
