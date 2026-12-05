import {describe,it,expect,vi} from "vitest";
import {createOwnerBridge,createCloudOwnerStores,type OwnerBridge} from "./cloud-owner-runtime.server";
const owner="11111111-1111-4111-8111-111111111111";
const apiUrl="https://c--00000000-0000-4000-8000-000000000000-prod.lovable.cloud";
describe("owner HTTPS bridge",()=>{
  it("sends only fixed metadata RPC arguments and a server credential",async()=>{
    const fetcher=vi.fn<typeof fetch>(async()=>new Response("true",{status:200}));
    const bridge=createOwnerBridge({apiUrl,serviceKey:"sb_secret_fixture",ownerId:owner,fetcher});
    expect(await bridge<boolean>("session",{sessionId:owner})).toBe(true);
    const [url,init]=fetcher.mock.calls[0]!;
    expect(url).toBe(apiUrl+"/rest/v1/rpc/dpg_owner_agent_bridge");
    expect(init?.redirect).toBe("error");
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
