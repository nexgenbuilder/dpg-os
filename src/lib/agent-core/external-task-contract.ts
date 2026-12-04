import {z} from "zod";
export const TASK_PROPOSAL_SCOPE="work.propose";
export const TASK_PROPOSAL_TOOL="propose_create_task";
export const TASK_STATUS_TOOL="get_task_request";
export const taskProposalSchema=z.object({request_id:z.string().describe("Stable client-generated UUID for safe retries"),title:z.string(),description:z.string(),priority:z.enum(["LOW","MEDIUM","HIGH","URGENT"]),due_at:z.string().describe("Future ISO 8601 timestamp including explicit timezone")}).strict();
export const taskStatusSchema=z.object({request_id:z.string()}).strict();
export const TASK_ACTION_TOOLS=[
 {name:TASK_PROPOSAL_TOOL,module:"work",risk:"approval",scopes:[TASK_PROPOSAL_SCOPE],description:"Request creation of a self-assigned follow-up task. Saves an immutable review request only; the employee must approve in Agent Center. Never executes a task from an agent credential.",readOnlyHint:false,inputSchema:taskProposalSchema},
 {name:TASK_STATUS_TOOL,module:"work",risk:"internal",scopes:[TASK_PROPOSAL_SCOPE],description:"Check a previously requested task action by exact request UUID. Reports pending, expired, approved or rejected; cannot approve or modify anything.",readOnlyHint:true,inputSchema:taskStatusSchema},
] as const;
