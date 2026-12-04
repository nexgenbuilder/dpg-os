import { describe, expect, it, vi } from "vitest";
import { createMcpHandler, MCP_PROTOCOL_VERSION } from "./mcp-http.server";
const token = "dpg_agent_v1.00000000-0000-0000-0000-000000000001." + "a".repeat(43);
const tool = { name: "business_snapshot", description: "Snapshot", inputSchema: {type:"object",additionalProperties:false} };
function fixture() {
  const list = vi.fn(async (value: string) => value === token ? [tool] : null);
  const call = vi.fn(async () => ({ status:"completed" as const, result:{pipeline:0} }));
  const handler = createMcpHandler({ allowedOrigins:["https://dpg.example"],allowRequest:async()=>true,list,call });
  const send = (method:string,params?:unknown,extra:Record<string,unknown>={},headers:Record<string,string>={}) =>
    handler(new Request("https://dpg.example/api/mcp",{method:"POST",headers:{authorization:"Bearer "+token,accept:"application/json, text/event-stream","content-type":"application/json","mcp-protocol-version":MCP_PROTOCOL_VERSION,...headers},
      body:JSON.stringify({jsonrpc:"2.0",id:1,method,params,...extra})}));
  return {list,call,send,handler};
}
describe("DPG MCP JSON transport",()=>{
  it("negotiates version and lists scoped tools",async()=>{
    const {send}=fixture();
    expect(await (await send("initialize",{protocolVersion:MCP_PROTOCOL_VERSION,capabilities:{},clientInfo:{name:"fixture",version:"1"}})).json()).toMatchObject({result:{protocolVersion:MCP_PROTOCOL_VERSION,capabilities:{tools:{listChanged:false}}}});
    expect(await (await send("tools/list")).json()).toMatchObject({result:{tools:[{name:tool.name,inputSchema:tool.inputSchema}]}});
  });
  it("routes calls to the governed executor and wraps results",async()=>{
    const {send,call}=fixture();
    expect(await (await send("tools/call",{name:tool.name,arguments:{}})).json()).toMatchObject({result:{isError:false}});
    expect(call).toHaveBeenCalledWith(token,tool.name,{});
  });
  it("rejects bad origin, protocol, authorization and malformed arguments",async()=>{
    const {send,call}=fixture();
    expect((await send("tools/list",undefined,{}, {origin:"https://evil.example"})).status).toBe(403);
    expect((await send("tools/list",undefined,{}, {"mcp-protocol-version":"unknown"})).status).toBe(400);
    expect((await send("tools/list",undefined,{}, {authorization:"Bearer fake"})).status).toBe(401);
    expect(await (await send("tools/call",{name:tool.name,arguments:[]})).json()).toMatchObject({error:{code:-32602}});
    expect(call).not.toHaveBeenCalled();
  });
  it("accepts initialized notification without a body and rejects GET streaming",async()=>{
    const {send,handler}=fixture();
    const notification=await send("notifications/initialized",undefined,{id:undefined});
    expect(notification.status).toBe(202);
    expect(await notification.text()).toBe("");
    expect((await handler(new Request("https://dpg.example/api/mcp",{headers:{authorization:"Bearer "+token}}))).status).toBe(405);
  });
});
