/** Policy prototype only. All arguments must come from trusted, freshly loaded server
 * records. Recheck on claim, every tool invocation and reply. Does not replace RLS,
 * membership, worker authentication, decision gates or an atomic request lease. */
type Audience = "company" | "personal";
type Context = {tenant:string; thread:string; record:string|null; tools:readonly string[]};
type Assignment = {tenant:string; audience:Audience; connection:string; revision:number};
type Request = Context & Assignment & {requester:string; expires:number};
type Principal = Context & {id:string; active:boolean};
type Responder = Assignment & {active:boolean; owner:string|null; tools:readonly string[]};

export function authorizeTurn(turn:Request, agent:Responder, employee:Principal, now:number):string[]|null {
  if (!employee.active || !agent.active || !Number.isFinite(now) || !Number.isFinite(turn.expires) ||
      now>=turn.expires || !turn.tenant || !turn.requester || !turn.thread || !turn.connection ||
      !Number.isSafeInteger(turn.revision) || turn.revision<1 ||
      turn.tenant!==employee.tenant || turn.tenant!==agent.tenant || turn.requester!==employee.id ||
      turn.thread!==employee.thread || turn.record!==employee.record ||
      turn.connection!==agent.connection || turn.revision!==agent.revision || turn.audience!==agent.audience)
    return null;
  if (turn.audience==="company" ? agent.owner!==null :
      turn.audience!=="personal" || agent.owner!==employee.id) return null;
  return [...new Set(turn.tools)].filter(name=>agent.tools.includes(name)&&employee.tools.includes(name));
}
