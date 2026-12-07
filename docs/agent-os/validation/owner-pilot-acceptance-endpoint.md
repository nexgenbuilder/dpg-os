# Owner pilot acceptance endpoint — December 7, 2026

Latest tested application checkpoint b36facfbd63f2d0a555ceda0b88c86dc5e66db0b; Actions run 47626478427 passed 524/524 application tests, 24/24 native groups, strict typecheck and production build. Native group for scope expansion passed with original credential preserved and current revision grant rebound. All 20 private functions referenced by rehearsal-operations.server.ts present in staging. Preview branch reviewed tool configuration contains 31 operations.

On December 7 the Vercel share link had expired. Added a protection exception only to the agent acceptance branch alias:
https://dpg-agent-staging-git-agent-os-task-batch-va-11ddb1-nexgen-c282.vercel.app
Deployment dpl_CpGaVP74GemCFHSdzEr4Tk7JLFh2. Verified alias override exists. Other deployment protection settings and the stable staging alias remain unchanged. This exposes the preview URL to network requests, not authenticated DPG data; retain application owner and operator-key checks. Vercel authorized fetch returned AUTH_MISSING. Independent unauthenticated HTTP probe unavailable due local DNS and web access limits. Do not claim external client reachability until Muse/Dots confirm. No credential values in source. Rollback: revoke alias-protection-override on this exact alias, not global project settings.

Both existing connections active, valid keys/current grants. Dots revision 1 with 7 scopes, Muse revision 2 with 4 scopes. No scope grant performed outside human Agent Center. User must retry Grant all reviewed capabilities; both assistants then rediscover 31 tools via bootstrap or MCP and test reads. Internal draft tests should use DEMO records only. No production or paid changes.
