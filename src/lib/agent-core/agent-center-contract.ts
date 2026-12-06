export const AGENT_CENTER_PATH = "/api/agent/admin";
export const PROVIDERS = [
  { id:"muse", name:"Muse", description:"Personal agent workflows" },
  { id:"dots", name:"Dots", description:"Ongoing assistance and briefings" },
  { id:"claude", name:"Claude", description:"Analysis and operational workflows" },
  { id:"other", name:"Other", description:"Compatible custom agent client" },
] as const;
export type ProviderId = typeof PROVIDERS[number]["id"];
export const PILOT_SCOPE_OPTIONS = [
  {id:"workforce.read",label:"Workforce schedules, hours and labor costs"},
  {id:"work.write",label:"Create internal rehearsal task batches"},
  {id:"finance.draft",label:"Create rehearsal invoice drafts"},
  {id:"estimating.draft",label:"Create rehearsal bid drafts"},
  { id:"crm.read", label:"Sales and customers" },
  { id:"projects.read", label:"Projects" },
  { id:"finance.read", label:"Financial intelligence" },
  { id:"work.read", label:"Tasks and workload" },
  { id:"estimating.read", label:"Estimating" },
  { id:"materials.read", label:"Materials and rates" },
  { id:"documents.read", label:"Bid documents" },
  { id:"media.read", label:"Media records" },
  { id:"work.propose", label:"Request task creation for employee review" },
] as const;
export type DurableConnectionStatus={consentCurrent:boolean;refreshAvailable:boolean;generation:number|null;accessExpiresAt:number|null;employeeEligible?:boolean;transport?:"manual"|"oauth";oauthRegistrationActive?:boolean};
export type AgentCenterConnection = {
  durable?:DurableConnectionStatus | undefined;
  id: string; label: string; provider: ProviderId; scopes: string[];
  status: "active" | "suspended" | "revoked"; expiresAt: number; delegationExpiresAt: number | null; firstSeenAt?:number|null; lastSeenAt?:number|null; credentialExpiresAt?:number|null;
};
export type AgentCenterActivity = { executionId: string; connectionId: string; operation: string; phase: "started" | "completed" | "failed"; createdAt: string };
export type AgentCenterTool = { name: string; module: string; scopes: readonly string[]; risk: string };
export type AgentTaskReview={requestId:string;connectionId:string;connectionRevision:number;status:string;title:string;description:string;priority:string;dueAt:string;expiresAt:string;taskId:string|null};
export type CompanyAgentConnection=Omit<AgentCenterConnection,"provider">&{provider:string;employeeId:string;revision:number};
export type CompanyAgentOverview={connections:CompanyAgentConnection[];truncated:boolean;disconnectHistory:{id:string;actorId:string;employeeId:string;connectionId:string;reason:string;createdAt:string}[]};
export type AgentCenterSnapshot = {
  streamlinedOwnerPilot?:boolean;
  companyAgents?:CompanyAgentOverview;
  durableRuntimeEnabled?:boolean;
  nativeOAuthEnabled?:boolean;
  durableSetupEnabled?:boolean;
  externalTaskRequestsEnabled?:boolean;
  taskRequests?:AgentTaskReview[];
  externalReadsEnabled: boolean;
  connections: AgentCenterConnection[]; activity: AgentCenterActivity[];
  tools: AgentCenterTool[];
};
