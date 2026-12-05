import {describe,it,expect,vi} from "vitest";
import {createOwnerBridge,createCloudOwnerStores,createCloudOwnerPilotRuntime,cloudOwnerOrigins,permitsCloudOwnerOrigin,type OwnerBridge} from "./cloud-owner-runtime.server";
const owner="11111111-1111-4111-8111-111111111111";
const apiUrl="https://c--00000000-0000-4000-8000-000000000000-prod.lovable.cloud";
describe("owner HTTPS bridge",()=>{
  it("sends only fixed metadata RPC arguments and a server credential",async()=>{
    const fetcher=vi.fn<typeof fetch>(async()=>new Response("true",{status:200}));
    const bridge=createOwnerBridge({apiUrl,serviceKey:"sb_secret_fixture",ownerId:owner,fetcher});
    expect(await bridge<boolean>("session",{sessionId:owner})).toBe(true);
    const [url,init]=fetcher.mock.calls[0]!;
    expect(url).toBe(apiUrl+"/rest/v1/rpc/dpg_owner_agent_bridge");
    expect(init?.redirect).toBe("manual");
    expect(init?.cache).toBeUndefined();
    expect(new Headers(init?.headers).get("cache-control")).toBe("no-store");
    expect(new Headers(init?.headers).get("authorization")).toBeNull();
    expect(new Headers(init?.headers).get("apikey")).toBe("sb_secret_fixture");
    expect(JSON.parse(String(init?.body))).toEqual({p_owner:owner,p_operation:"session",p_args:{sessionId:owner}});
    expect(()=>createOwnerBridge({apiUrl:"https://example.invalid",serviceKey:"sb_secret_fixture",ownerId:owner})).toThrow();
    expect(()=>createOwnerBridge({apiUrl,serviceKey:"sb_publishable_fixture",ownerId:owner})).toThrow();
  });
  it("does not expose private provider response errors",async()=>{
    const fetcher=vi.fn<typeof fetch>(async()=>new Response("private fixture error",{status:500}));
    const bridge=createOwnerBridge({apiUrl,serviceKey:"sb_secret_fixture",ownerId:owner,fetcher});
    await expect(bridge("owner")).rejects.toThrow("Owner metadata RPC unavailable.");
  });
  it("rejects unrelated identities without calling the backend",async()=>{
    const bridge=vi.fn(async()=>true) as unknown as OwnerBridge;
    const stores=createCloudOwnerStores(bridge,owner);
    expect(await stores.employeeLookup("other")).toBeNull();
    expect(await stores.isSessionActive("other",owner)).toBe(false);
    expect(await stores.connections.revoke(owner,"other",1,Date.now())).toBe(false);
    expect(await stores.delegations.find(owner,"other")).toBeNull();
    expect(bridge).not.toHaveBeenCalled();
  });
  it("creates and revokes via single atomic RPC operations",async()=>{
    const bridge=vi.fn(async()=>true) as unknown as OwnerBridge;
    const stores=createCloudOwnerStores(bridge,owner);
    const now=Date.now(),expiresAt=now+60000;
    const connection={id:owner,employeeId:owner,provider:"other" as const,label:"Fixture",scopes:["crm.read"],status:"active" as const,expiresAt,revision:1};
    const credential={id:owner,connectionId:owner,digest:"a".repeat(64),expiresAt,revokedAt:null};
    await stores.connections.create({connection,credential});
    expect(bridge).toHaveBeenCalledTimes(1);
    expect(bridge).toHaveBeenCalledWith("create",expect.objectContaining({connectionId:owner,credentialId:owner,scopes:["crm.read"]}));
    expect(await stores.connections.revoke(owner,owner,1,now)).toBe(true);
    expect(bridge).toHaveBeenLastCalledWith("revoke",{connectionId:owner,revision:1});
  });
});

describe("DPG cloud preview origin policy",()=>{
  const api="https://c--09d87aa4-5279-4383-a5dd-b13dbe17f622-prod.lovable.cloud";
  const production="https://dpgoutdoorliving.com";
  const preview="https://id-preview--6f174d28-fe1f-4acb-9b6f-013c8c4e5f80.lovable.app";
  it("pins preview access to this backend and canonical origin",()=>{
    expect(cloudOwnerOrigins(api,production)).toEqual([production,preview]);
    expect(cloudOwnerOrigins(apiUrl,production)).toEqual([production]);
    expect(cloudOwnerOrigins(api,"https://example.invalid")).toEqual(["https://example.invalid"]);
    const allowed=cloudOwnerOrigins(api,production);
    expect(permitsCloudOwnerOrigin(new Request(preview+"/api/agent/admin"),allowed)).toBe(true);
    expect(permitsCloudOwnerOrigin(new Request(preview+"/api/agent/admin",{headers:{origin:production}}),allowed)).toBe(false);
    expect(permitsCloudOwnerOrigin(new Request("https://other.lovable.app/api/agent/admin"),allowed)).toBe(false);
  });
  it("allows setup and discovery to reach authentication but not preview execution",async()=>{
    const runtime=createCloudOwnerPilotRuntime({apiUrl:api,serviceKey:"sb_secret_fixture",ownerId:owner,
      origin:production,encryptionKey:"a".repeat(64),reviewedTools:["sales_pipeline"]});
    for(const host of [production,preview]){
      expect((await runtime.center(new Request(host+"/api/agent/admin"))).status).toBe(401);
      expect((await runtime.operator(new Request(host+"/api/agent/v1/tools"))).status).toBe(401);
    }
    const rejected=await runtime.center(new Request("https://other.lovable.app/api/agent/admin"));
    expect(rejected.status).toBe(403);
    expect(await rejected.json()).toEqual({error:{code:"FORBIDDEN_ORIGIN"}});
    expect((await runtime.operator(new Request(preview+"/api/agent/v1/execute",{method:"POST"}))).status).toBe(403);
    expect((await runtime.mcp(new Request(preview+"/api/mcp",{method:"POST"}))).status).toBe(403);
  });
});

describe("Cloud metadata diagnostics",()=>{
  it.each([[401,"AGENT_METADATA_AUTH"],[403,"AGENT_METADATA_AUTH"],[404,"AGENT_METADATA_SCHEMA"],[500,"AGENT_METADATA_BACKEND"]])("categorizes HTTP %s without exposing backend text",async(status,code)=>{
    const bridge=createOwnerBridge({apiUrl,ownerId:owner,serviceKey:"sb_secret_fixture",fetcher:vi.fn<typeof fetch>(async()=>new Response("private backend error",{status:Number(status)}))});
    await expect(bridge("owner")).rejects.toMatchObject({code,message:"Owner metadata RPC unavailable."});
  });
  it("rejects invalid boolean results and categorizes network errors",async()=>{
    const bad=createOwnerBridge({apiUrl,ownerId:owner,serviceKey:"sb_secret_fixture",fetcher:vi.fn<typeof fetch>(async()=>new Response('"true"'))});
    await expect(bad("session")).rejects.toMatchObject({code:"AGENT_METADATA_RESPONSE"});
    const offline=createOwnerBridge({apiUrl,ownerId:owner,serviceKey:"sb_secret_fixture",fetcher:vi.fn<typeof fetch>(async()=>{throw new Error("private network detail")})});
    await expect(offline("owner")).rejects.toMatchObject({code:"AGENT_METADATA_NETWORK"});
  });
});

describe("Cloud worker fetch compatibility",()=>{
  it("uses the host fetch receiver without compatibility-dependent request options",async()=>{
    const hostFetch=vi.fn<typeof fetch>(function(this:unknown,_resource,init){
      expect(this).toBe(globalThis);
      expect(init?.cache).toBeUndefined();
      expect(init?.redirect).toBe("manual");
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return Promise.resolve(new Response("true",{status:200}));
    });
    vi.stubGlobal("fetch",hostFetch);
    try {
      const bridge=createOwnerBridge({apiUrl,ownerId:owner,serviceKey:"sb_secret_fixture"});
      await expect(bridge<boolean>("health")).resolves.toBe(true);
      expect(hostFetch).toHaveBeenCalledTimes(1);
    } finally {vi.unstubAllGlobals();}
  });
  it("rejects redirects without sending the credential to any other endpoint",async()=>{
    const fetcher=vi.fn<typeof fetch>(async()=>new Response(null,{status:307,headers:{location:"https://example.invalid"}}));
    const bridge=createOwnerBridge({apiUrl,ownerId:owner,serviceKey:"sb_secret_fixture",fetcher});
    await expect(bridge("health")).rejects.toMatchObject({code:"AGENT_METADATA_BACKEND"});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
