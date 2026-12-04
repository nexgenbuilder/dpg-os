import { jsonResponse } from "./transport-utils";

const paths = new Set(["/api/mcp","/api/agent/v1/tools","/api/agent/v1/execute","/api/agent/admin"]);
export function isAgentRoute(path:string){ return paths.has(path); }
type Handlers = { mcp:(request:Request)=>Promise<Response>; operator:(request:Request)=>Promise<Response>; center:(request:Request)=>Promise<Response> };
export function createAgentDispatcher(load:()=>Promise<Handlers|null>){
  return async (request:Request)=>{
    const path=new URL(request.url).pathname;
    if(!isAgentRoute(path))return jsonResponse(404,{error:{code:"NOT_FOUND"}});
    try {
      const runtime=await load();
      if(!runtime)return jsonResponse(503,{error:{code:"PILOT_DISABLED"}});
      return path==="/api/mcp"?await runtime.mcp(request):path==="/api/agent/admin"?await runtime.center(request):await runtime.operator(request);
    } catch {return jsonResponse(503,{error:{code:"PILOT_UNAVAILABLE"}});}
  };
}
// No dynamic import, SQL connection or secrets are read when disabled.
export const dispatchAgentRoute=createAgentDispatcher(async()=>{
  if(process.env["DPG_AGENT_PILOT_MODE"]!=="staging")return null;
  const {getStagingPilotRuntime}=await import("./staging-runtime.server");
  return getStagingPilotRuntime();
});
