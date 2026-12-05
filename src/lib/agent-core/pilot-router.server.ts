import {DISCOVERY_PATHS} from "./agent-bootstrap.server";
import {OAUTH_PATHS,isOAuthPath} from "./oauth-transport-contract";
import {DURABLE_MCP_PATH,DURABLE_OPERATOR_PATHS,isDurableOperatorPath} from "./durable-operator-contract";
import { externalReadsVerified } from "./pilot-gates.server";
import { jsonResponse, classifyPilotFailure, PilotStartupError } from "./transport-utils";

const paths = new Set([
  "/api/mcp",
  "/api/agent/v1/tools",
  "/api/agent/v1/execute",
  "/api/agent/admin",
  ...DISCOVERY_PATHS,
  ...Object.values(DURABLE_OPERATOR_PATHS),DURABLE_MCP_PATH,...OAUTH_PATHS,
]);
export function isAgentRoute(path: string) {
  return paths.has(path);
}
type Handlers = {
  close?: () => Promise<void>;
  discovery?: (request:Request)=>Promise<Response>;
  mcp: (request: Request) => Promise<Response>;
  operator: (request: Request) => Promise<Response>;
  center: (request: Request) => Promise<Response>;
  durable?: (request: Request) => Promise<Response>;
  durableMcp?: (request: Request) => Promise<Response>;
  oauth?: (request:Request)=>Promise<Response>;
};
export function createAgentDispatcher(
  load: () => Promise<Handlers | null>,
  readsVerified: () => boolean,
) {
  return async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (!isAgentRoute(path)) return jsonResponse(404, { error: { code: "NOT_FOUND" } });
    let runtime: Handlers | null = null;
    try {
      runtime = await load();
      if (!runtime) return jsonResponse(503, { error: { code: "PILOT_DISABLED",message:"Agent runtime disabled.",next_step:"Contact your workspace administrator." } });
      if (path !== "/api/agent/admin" && path !== "/api/agent/v1/tools" && !readsVerified())
        return jsonResponse(503, { error: { code: "EXTERNAL_READS_DISABLED",message:"External agent execution disabled.",next_step:"Contact your workspace administrator." } });
      if(DISCOVERY_PATHS.some(p=>p===path))return runtime.discovery?await runtime.discovery(request):jsonResponse(503,{error:{code:"DISCOVERY_NOT_ENABLED",message:"Discovery is not enabled for this runtime.",next_step:"Use GET /api/agent/v1/tools for the existing scoped registry."}});
      if(isOAuthPath(path))return runtime.oauth?await runtime.oauth(request):jsonResponse(503,{error:{code:"OAUTH_DISABLED"}});
      if(path===DURABLE_MCP_PATH)return runtime.durableMcp?await runtime.durableMcp(request):jsonResponse(503,{error:{code:"DURABLE_AUTHORIZATION_DISABLED"}});
      if(isDurableOperatorPath(path))return runtime.durable?await runtime.durable(request):jsonResponse(503,{error:{code:"DURABLE_AUTHORIZATION_DISABLED"}});
      return path === "/api/mcp"
        ? await runtime.mcp(request)
        : path === "/api/agent/admin"
          ? await runtime.center(request)
          : await runtime.operator(request);
    } catch (failure) {
      const code=classifyPilotFailure(failure)??"PILOT_UNAVAILABLE";
      // Only known application-defined messages are safe; never log driver text.
      console.error("[DPG pilot startup]",code,failure instanceof PilotStartupError?failure.message:"");
      return jsonResponse(503, { error: { code } });
    } finally {
      await runtime?.close?.().catch(() => {});
    }
  };
}
// No dynamic import, SQL connection or secrets are read when disabled.
export const dispatchAgentRoute = createAgentDispatcher(async () => {
  const mode=process.env["DPG_AGENT_PILOT_MODE"];
  if(mode!=="owner-pilot"&&(mode!=="employee-pilot"||process.env["DPG_AGENT_EMPLOYEE_ENROLLMENT"]!=="authorization-verified"))return null;
  const { getPlatformPilotRuntime } = await import("./platform-runtime.server");
  return getPlatformPilotRuntime();
}, externalReadsVerified);
