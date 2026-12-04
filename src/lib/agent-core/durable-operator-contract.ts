export const DURABLE_OPERATOR_PATHS={
 refresh:"/api/agent/v2/token",
 tools:"/api/agent/v2/tools",
 execute:"/api/agent/v2/execute",
} as const;
export const DURABLE_MCP_PATH="/api/mcp/v2";
export const DURABLE_READ_TOOLS=["my_work_summary"] as const;
export const DURABLE_WORK_TOOL={
 name:"my_work_summary",version:"1.0.0",module:"work",risk:"internal",scopes:["work.read"],
 description:"Summarize the current employee's saved open and in-progress assigned tasks. No changes are made.",
 inputSchema:{type:"object",properties:{},required:[],additionalProperties:false},
 readOnlyHint:true,
} as const;
export function isDurableOperatorPath(path:string){
 return Object.values(DURABLE_OPERATOR_PATHS).some(p=>p===path);
}
