import { describe, expect, it, vi } from "vitest";
import { createAgentDispatcher, isAgentRoute } from "./pilot-router.server";
describe("DPG agent route gate",()=>{
  it("returns an explicit disabled response without calling any runtime handler",async()=>{
    const dispatch=createAgentDispatcher(async()=>null,()=>false);
    const result=await dispatch(new Request("https://dpg.example/api/mcp"));
    expect(result.status).toBe(503);
    expect(await result.json()).toMatchObject({error:{code:"PILOT_DISABLED",next_step:expect.any(String)}});
    expect(result.headers.get("cache-control")).toBe("no-store");
  });
  it("routes only the explicit operator, MCP and center paths",async()=>{
    const mcp=vi.fn(async()=>new Response("mcp")),operator=vi.fn(async()=>new Response("operator")),center=vi.fn(async()=>new Response("center"));
    const dispatch=createAgentDispatcher(async()=>({mcp,operator,center}),()=>true);
    for(const [path,label] of [["/api/mcp","mcp"],["/api/agent/v1/tools","operator"],["/api/agent/v1/execute","operator"],["/api/agent/admin","center"]]){
      expect(isAgentRoute(path!)).toBe(true);
      expect(await (await dispatch(new Request("https://dpg.example"+path))).text()).toBe(label);
    }
    expect((await dispatch(new Request("https://dpg.example/api/chat"))).status).toBe(404);
    expect(mcp).toHaveBeenCalledTimes(1);expect(operator).toHaveBeenCalledTimes(2);expect(center).toHaveBeenCalledTimes(1);
  });
  it("sanitizes missing infrastructure errors",async()=>{
    const dispatch=createAgentDispatcher(async()=>{throw new Error("private backend error");},()=>false);
    expect(await (await dispatch(new Request("https://dpg.example/api/agent/admin"))).json()).toEqual({error:{code:"PILOT_UNAVAILABLE"}});
  });
});
