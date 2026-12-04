import {test} from "node:test";
import assert from "node:assert/strict";
import {validateAuthorizationRequest,createAuthorizationCode,matchesAuthorizationCode} from "./oauth-policy.ts";
const now=1800000000000;
const resource="https://dpg.example/api/mcp/v2";
const redirect="https://client.example/oauth/callback";
const clients=[{id:"registered-client",redirectUris:[redirect]}];
const verifier="dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const challenge="E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const request=()=>new URLSearchParams({client_id:clients[0]!.id,redirect_uri:redirect,resource,state:"random-client-state",code_challenge:challenge,code_challenge_method:"S256",response_type:"code",scope:"work.read"});
function fixture(){const validated=validateAuthorizationRequest(request(),clients,resource)!;assert.ok(validated);const {code,record}=createAuthorizationCode(validated,"employee",now);return {code,record,params:new URLSearchParams({grant_type:"authorization_code",code,client_id:validated.clientId,redirect_uri:redirect,resource,code_verifier:verifier})};}
test("registered exact redirect, resource and RFC 7636 S256 vector",()=>{const f=fixture();assert.equal(matchesAuthorizationCode(f.record,f.params,now+1),true);assert.notEqual(f.record.digest,f.code);assert.equal("state" in f.record,false);});
test("rejects invalid redirects, clients, resource, scope, downgrade and duplicate parameters",()=>{for(const [key,value] of [["redirect_uri",redirect+"/"],["redirect_uri","https://client.example.evil/callback"],["client_id","unknown"],["resource",resource+"/"],["scope","work.read crm.read"],["code_challenge_method","plain"],["response_type","token"],["state",""]]){const p=request();p.set(key!,value!);assert.equal(validateAuthorizationRequest(p,clients,resource),null,key);}const duplicate=request();duplicate.append("resource",resource);assert.equal(validateAuthorizationRequest(duplicate,clients,resource),null);});
test("redemption requires exact client, redirect, resource, verifier and code",()=>{const f=fixture();for(const [key,value] of [["client_id","other"],["redirect_uri",redirect+"/"],["resource",resource+"/"],["code_verifier","a".repeat(43)],["code","b".repeat(43)]]){const p=new URLSearchParams(f.params);p.set(key!,value!);assert.equal(matchesAuthorizationCode(f.record,p,now),false,key);}const p=new URLSearchParams(f.params);p.append("code",f.code);assert.equal(matchesAuthorizationCode(f.record,p,now),false);});
test("expired or consumed code is denied",()=>{const f=fixture();assert.equal(matchesAuthorizationCode(f.record,f.params,now+120000),false);assert.equal(matchesAuthorizationCode({...f.record,consumedAt:now+1},f.params,now+2),false);});
