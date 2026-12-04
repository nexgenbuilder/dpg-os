export const OAUTH_RESOURCE_PATH="/api/mcp/oauth";
export const OAUTH_SERVER_METADATA_PATH="/.well-known/oauth-authorization-server";
export const OAUTH_RESOURCE_METADATA_PATH="/.well-known/oauth-protected-resource"+OAUTH_RESOURCE_PATH;
export const OAUTH_TOKEN_PATH="/api/agent/oauth/token";
export const OAUTH_BROWSER_PATHS=["/api/agent/oauth/authorize","/api/agent/oauth/consent"] as const;
export const OAUTH_PATHS=[OAUTH_RESOURCE_PATH,OAUTH_SERVER_METADATA_PATH,OAUTH_RESOURCE_METADATA_PATH,OAUTH_TOKEN_PATH,...OAUTH_BROWSER_PATHS] as const;
export function isOAuthPath(path:string){return OAUTH_PATHS.some(p=>p===path);}
