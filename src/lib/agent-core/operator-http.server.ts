import { listPilotTools, runPilotTool, type AgentSessionDependencies } from "./agent-session.server";

const MAX_BODY = 32 * 1024;
const response = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
});
const fail = (status: number, code: string) => response(status, { error: { code } });
async function boundedBody(request: Request): Promise<unknown> {
  if (!request.body) throw new Error("Missing body.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0, body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY) throw new Error("Payload too large.");
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
export type OperatorHttpDependencies = {
  sessions: AgentSessionDependencies;
  /** Deployment-owned trusted edge limiter, before credential lookup. */
  allowRequest: (request: Request) => Promise<boolean>;
};
/** Transport implementation only. Not registered as a public route.
 * Expose only after staging auth, audit, throttling and tool review pass. */
export function createOperatorHandler(deps: OperatorHttpDependencies) {
  return async (request: Request): Promise<Response> => {
    try {
      if (!(await deps.allowRequest(request))) return fail(429, "RATE_LIMITED");
      const path = new URL(request.url).pathname;
      const isList = path === "/api/agent/v1/tools" && request.method === "GET";
      const isExecute = path === "/api/agent/v1/execute" && request.method === "POST";
      if (!isList && !isExecute) return fail(404, "NOT_FOUND");
      const header = request.headers.get("authorization") ?? "";
      if (!/^Bearer dpg_agent_v1\.[^\s]+$/i.test(header) || header.length > 110) return fail(401, "UNAUTHORIZED");
      const token = header.slice(7);
      if (isList) {
        const tools = await listPilotTools(deps.sessions, token);
        return tools === null ? fail(401, "CONNECTION_UNAVAILABLE") : response(200, { tools });
      }
      if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return fail(415, "UNSUPPORTED_MEDIA_TYPE");
      let payload: unknown;
      try { payload = await boundedBody(request); } catch { return fail(400, "INVALID_BODY"); }
      if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
          !("name" in payload) || typeof payload.name !== "string" || !/^[a-z][a-z0-9_]{0,79}$/.test(payload.name) ||
          !("input" in payload) || Object.keys(payload).some(k => k !== "name" && k !== "input")) return fail(400, "INVALID_BODY");
      const result = await runPilotTool(deps.sessions, token, payload.name, payload.input);
      if (!result) return fail(401, "CONNECTION_UNAVAILABLE");
      if (result.status === "completed") return response(200, result);
      return response(result.status === "failed" ? 503 : result.error.code === "INVALID_INPUT" ? 400 : 403, result);
    } catch { return fail(503, "OPERATOR_UNAVAILABLE"); }
  };
}
