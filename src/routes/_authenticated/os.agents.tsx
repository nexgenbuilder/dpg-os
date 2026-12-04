import {parseOAuthSearch} from "@/lib/agent-core/oauth-browser-navigation";
import { createFileRoute } from "@tanstack/react-router";
import {OAuthConsentPanel} from "@/components/os/oauth-consent-panel";
import { AgentCenter } from "@/components/os/agent-center";
export const Route = createFileRoute("/_authenticated/os/agents")({
  staticData: {sitemap:false},
  head:()=>({meta:[{title:"Agent Center · DPG OS"},{name:"robots",content:"noindex"}]}),
  validateSearch:parseOAuthSearch,
  component:AgentPage,
});

function AgentPage(){
 const {oauth_request:id}=Route.useSearch();
 return id?<OAuthConsentPanel key={id} requestId={id}/>:<AgentCenter/>;
}
