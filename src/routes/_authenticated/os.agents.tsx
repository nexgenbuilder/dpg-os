import { createFileRoute } from "@tanstack/react-router";
import {OAuthConsentPanel} from "@/components/os/oauth-consent-panel";
import { AgentCenter } from "@/components/os/agent-center";
export const Route = createFileRoute("/_authenticated/os/agents")({
  head:()=>({meta:[{title:"Agent Center · DPG OS"},{name:"robots",content:"noindex"}]}),
  component:AgentPage,
});

function AgentPage(){
 const id=new URLSearchParams(window.location.search).get("oauth_request");
 return id&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)?<OAuthConsentPanel key={id} requestId={id}/>:<AgentCenter/>;
}
