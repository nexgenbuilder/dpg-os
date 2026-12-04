import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { createNativeOAuthRuntime } from "../../../src/lib/agent-core/native-oauth-runtime.server";
import { MCP_PROTOCOL_VERSION } from "../../../src/lib/agent-core/mcp-http.server";
import { createCompanyAgentAdmin } from "../../../src/lib/agent-core/company-agent-admin.server";
import { revokePilotConnection } from "../../../src/lib/agent-core/connections.server";
import { createPersistentConnectionStore } from "../../../src/lib/agent-core/persistence.server";

if (!process.env.FIXTURE_DIR?.startsWith("/")) throw Error("Run native/run.sh");
const config = {
  host: process.env.FIXTURE_DIR,
  port: 35439,
  database: "postgres",
  onnotice: () => {},
};
const admin = postgres({ ...config, username: "postgres" }),
  sql = postgres({ ...config, username: "fixture_metadata" });
const adapt = (tx) => ({
  query: (statement, params) =>
    tx.unsafe(
      statement,
      params.map((p) => (Array.isArray(p) ? tx.array(p) : p)),
    ),
});
const db = { ...adapt(sql), transaction: (run) => sql.begin((tx) => run(adapt(tx))) };
const origin = "https://fixture.invalid",
  resource = origin + "/api/mcp/oauth",
  redirect = "https://client.invalid/callback",
  client = "synthetic-client";
const actor = "00000000-0000-4000-8000-000000000001",
  owner = randomUUID(),
  ownerSession = randomUUID();
let session = randomUUID();
const runtime = createNativeOAuthRuntime({
  db,
  teamMode: true,
  ownerId: owner,
  reviewedTools: ["my_work_summary"],
  origin,
  clients: [{ id: client, redirectUris: [redirect] }],
  allowedOrigins: [origin],
  allowRequest: async () => true,
});
const fixtureExpiry = Math.floor(Date.now() / 1000) + 600;
function jwt(aal) {
  return (
    "header." +
    Buffer.from(
      JSON.stringify({
        sub: actor,
        session_id: session,
        aal,
        exp: fixtureExpiry,
      }),
    ).toString("base64url") +
    ".signature"
  );
}
process.env.SUPABASE_URL = origin;
process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_fixture";
globalThis.fetch = async (input, init) => {
  const r = new Request(input, init);
  assert.equal(new URL(r.url).origin, origin);
  assert.equal(r.method, "GET");
  assert.ok(
    [jwt("aal2"), jwt("aal1")].some((t) => r.headers.get("authorization") === "Bearer " + t),
  );
  switch (new URL(r.url).pathname) {
    case "/auth/v1/user":
      return Response.json({ id: actor, email: "accounting@example.invalid" });
    case "/rest/v1/profiles":
      return Response.json({ full_name: "Synthetic accountant", is_active: true });
    case "/rest/v1/user_roles":
      return Response.json([{ role: "accounting" }]);
    default:
      throw Error("Unexpected identity fixture request");
  }
};
const send = (path, init) => runtime(new Request(origin + path, init));
const form = (params) =>
  send("/api/agent/oauth/token", { method: "POST", body: new URLSearchParams(params) });
const call = (token, method, params) =>
  send("/api/mcp/oauth", {
    method: "POST",
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": MCP_PROTOCOL_VERSION,
    },
    body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
  });
try {
  await admin.unsafe("create role fixture_metadata login in role dpg_agent_metadata");
  await admin`insert into auth.users(id,email) values (${owner},'owner@example.invalid')`;
  await admin`insert into public.user_roles(user_id,role) values (${owner},'owner_admin') on conflict do nothing`;
  await admin`insert into auth.sessions(id,user_id,created_at) values(${ownerSession},${owner},now())`;
  await admin`insert into dpg_agent_private.pilot_owner(employee_id) values (${owner})`;
  await admin`insert into dpg_agent_private.enrolled_employees(employee_id,enabled) values(${actor},true)`;
  await admin`insert into public.tasks(title,assigned_to) values ('Synthetic personal task',${actor}),('Synthetic private owner task',${owner})`;
  for (const disconnect of [
    "employee",
    "company",
    "concurrent refresh",
    "concurrent code exchange",
  ]) {
    session = randomUUID();
    await admin`insert into auth.sessions(id,user_id,created_at) values (${session},${actor},now())`;
    const verifier = randomBytes(32).toString("base64url"),
      state = randomUUID();
    const request = new URLSearchParams({
      client_id: client,
      redirect_uri: redirect,
      resource,
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      response_type: "code",
      scope: "work.read",
    });
    const start = await send("/api/agent/oauth/authorize?" + request);
    assert.equal(start.status, 303);
    const cookie = start.headers.get("set-cookie").split(";")[0];
    const requestId = new URL(start.headers.get("location"), origin).searchParams.get(
      "oauth_request",
    );
    const decide = (action, aal) =>
      send("/api/agent/oauth/consent", {
        method: "POST",
        headers: {
          cookie,
          authorization: "Bearer " + jwt(aal),
          origin,
          "content-type": "application/json",
        },
        body: JSON.stringify({ requestId, action }),
      });
    assert.equal((await decide("review", "aal1")).status, 200);
    assert.equal((await decide("approve", "aal1")).status, 403);
    const approved = await decide("approve", "aal2");
    assert.equal(approved.status, 200);
    const callback = new URL((await approved.json()).redirectTo);
    assert.equal(callback.origin + callback.pathname, redirect);
    assert.equal(callback.searchParams.get("state"), state);
    const exchange = () =>
      form({
        grant_type: "authorization_code",
        code: callback.searchParams.get("code"),
        client_id: client,
        redirect_uri: redirect,
        resource,
        code_verifier: verifier,
      });
    if (disconnect === "concurrent code exchange") {
      const responses = await Promise.all([exchange(), exchange()]);
      assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400]);
      const pair = await responses.find((r) => r.status === 200).json();
      assert.equal((await call(pair.access_token, "tools/list")).status, 401);
      continue;
    }
    const issued = await exchange();
    assert.equal(issued.status, 200);
    const pair = await issued.json();
    const renew = () =>
      form({
        grant_type: "refresh_token",
        client_id: client,
        resource,
        refresh_token: pair.refresh_token,
      });
    await admin`delete from auth.sessions where id=${session}`;
    const list = await call(pair.access_token, "tools/list");
    assert.deepEqual(
      (await list.json()).result.tools.map((t) => t.name),
      ["my_work_summary"],
    );
    const work = await call(pair.access_token, "tools/call", {
      name: "my_work_summary",
      arguments: {},
    });
    const result = (await work.json()).result;
    assert.equal(result.isError, false);
    assert.match(result.content[0].text, /Synthetic personal task/);
    assert.doesNotMatch(result.content[0].text, /Synthetic private owner task/);
    if (disconnect === "concurrent refresh") {
      const responses = await Promise.all([renew(), renew()]);
      assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400]);
      const replacement = await responses.find((r) => r.status === 200).json();
      assert.equal((await call(replacement.access_token, "tools/list")).status, 401);
      continue;
    }
    const renewed = await renew();
    assert.equal(renewed.status, 200);
    const next = await renewed.json();
    const id = (
      await sql`select connection_id as id from dpg_agent_private.oauth_authorization_codes where digest=${createHash("sha256").update(callback.searchParams.get("code")).digest("hex")}`
    )[0].id;
    assert.equal((await call(next.access_token, "tools/list")).status, 200);
    if (disconnect === "company") {
      assert.equal(
        await createCompanyAgentAdmin(db, owner).disconnect(
          { employeeId: owner, sessionId: ownerSession },
          id,
          1,
          "Synthetic review",
        ),
        true,
      );
    } else {
      assert.equal(
        await revokePilotConnection(
          createPersistentConnectionStore(db),
          { userId: actor, roles: ["accounting"], active: true },
          id,
          Date.now(),
          true,
        ),
        true,
      );
    }
    assert.equal((await call(next.access_token, "tools/list")).status, 401);
    assert.equal(
      (
        await form({
          grant_type: "refresh_token",
          client_id: client,
          resource,
          refresh_token: next.refresh_token,
        })
      ).status,
      400,
    );
    assert.ok(
      (
        await admin`select id from dpg_agent_private.execution_events where connection_id=${id} and phase='completed'`
      ).length,
    );
  }
  console.log(
    "PASS native OAuth consent, MFA boundary, scoped MCP read after sign-out, renewal, employee/company revocation and concurrent code redemption",
  );
} finally {
  await Promise.all([sql.end(), admin.end()]);
}
