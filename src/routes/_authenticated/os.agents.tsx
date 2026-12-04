import { createFileRoute } from "@tanstack/react-router";
import { AgentCenter } from "@/components/os/agent-center";
export const Route = createFileRoute("/_authenticated/os/agents")({
  head:()=>({meta:[{title:"Agent Center · DPG OS"},{name:"robots",content:"noindex"}]}),
  component:AgentCenter,
});
