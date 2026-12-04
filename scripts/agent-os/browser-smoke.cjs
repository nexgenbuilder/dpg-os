const { chromium, expect: baseExpect } = require("@playwright/test");
const expect = baseExpect.configure({ timeout: 30100 });
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const origin = "http://127.0.0.1:" + Number(process.env.DPG_SMOKE_PORT || 3010);
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const user = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      email: "fixture@example.invalid",
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
    };
    const session = {
      access_token:
        "header." +
        Buffer.from(
          JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
        ).toString("base64url") +
        ".sig",
      refresh_token: "synthetic",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: "bearer",
      user,
    };
    await context.addInitScript(
      ({ origin, session }) => {
        if (location.origin === origin)
          localStorage.setItem("sb-127-auth-token", JSON.stringify(session));
      },
      { origin, session },
    );
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    let role = "owner_admin";
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.origin === origin) return route.continue();
      if (u.origin !== "http://127.0.0.1:54321") return route.abort();
      const p = u.pathname;
      let data = [];
      if (p === "/auth/v1/user") data = user;
      if (p.endsWith("/profiles") && u.searchParams.has("id"))
        data = { email: user.email, full_name: "Synthetic owner", tour_completed_at: "2026-01-01", is_active: true };
      if (p.endsWith("/user_roles")) data = [{ role }];
      if (p.endsWith("/can_write")) data = role === "owner_admin";
      if (p.endsWith("/read_company_receipt_command"))
        data = {
          drafts: [],
          activity: [],
          missingReceiptReferences: 0,
          asOf: new Date().toISOString(),
        };
      return route.fulfill({
        json: data,
        headers: { "content-range": "*/0", "access-control-expose-headers": "content-range" },
      });
    });
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [view, title] of [
        ["receipt-command", "Company receipt command center"],
        ["workforce", "Schedule employees"],
        ["expenses", "Itemized receipt intake"],
      ]) {
        await page.goto(origin + "/os/financials?view=" + view, { waitUntil: "domcontentloaded" });
        await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
        if (view === "receipt-command") {
          await page.getByLabel("Activity start (UTC)").fill("2010-01-01");
          await page.getByRole("button", { name: "Apply activity range" }).click();
          await expect(page.getByText("Choose 1–31 valid calendar days.")).toBeVisible();
        } else if (view === "workforce") {
          await page.getByLabel("Employee name").fill("Synthetic crew");
          await expect(page.getByRole("button", { name: "Add employee" })).toBeDisabled();
        } else {
          const count = await page.getByRole("button", { name: "Remove line" }).count();
          await page.getByRole("button", { name: "Add purchase line" }).click();
          await expect(page.getByRole("button", { name: "Remove line" })).toHaveCount(count + 1);
        }
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          "overflow " + width + " " + view,
        );
        console.log("PASS", width, view);
      }
    }
    for (const [route, heading] of [["work-orders", "Work Orders & Material Lists"], ["payroll", "Crew Timesheets & Payroll"], ["library", "Document Library"], ["messages", "Messages"]]) {
      await page.goto(origin + "/os/" + route);
      await expect(page.getByRole("heading", {name: heading, exact: true}).first()).toBeVisible();
    }
    await page.getByRole("button", {name: "New conversation"}).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    console.log("PASS recovered mobile work orders, payroll, document library and new conversation");
    role = "field";
    await page.goto(origin + "/os/financials?view=receipt-command");
    await expect(page.getByText(/Company receipt oversight is restricted/)).toBeVisible();
    console.log("PASS limited employee receipt oversight boundary");
    const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pending = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const redirect = "https://client.invalid/callback";
    let approved = false;
    await guest.route("**/*", async (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (u.origin === origin) {
        if (u.pathname === "/api/agent/oauth/consent") {
          const action = req.postDataJSON();
          assert.equal(action.requestId, pending);
          if (action.action === "review")
            return route.fulfill({
              json: {
                clientId: "Registered fixture",
                redirectUri: redirect,
                resource: origin + "/api/mcp/oauth",
                scope: "work.read",
              },
            });
          assert.equal(action.action, "approve");
          approved = true;
          return route.fulfill({
            json: { redirectTo: redirect + "?code=" + "a".repeat(43) + "&state=fixture" },
          });
        }
        return route.continue();
      }
      if (u.origin === "https://client.invalid")
        return route.fulfill({ body: "Synthetic callback" });
      if (u.origin !== "http://127.0.0.1:54321") return route.abort();
      if (u.pathname === "/auth/v1/token")
        return route.fulfill({ json: { ...session, expires_in: 3600 } });
      if (u.pathname === "/auth/v1/user") return route.fulfill({ json: user });
      return route.fulfill({
        json: u.pathname.endsWith("user_roles")
          ? [{ role }]
          : u.pathname.endsWith("profiles")
            ? { full_name: "Synthetic employee", tour_completed_at: "2026-01-01", is_active: true }
            : [],
      });
    });
    const auth = await guest.newPage();
    await auth.goto(origin + "/os/agents?oauth_request=" + pending);
    await expect(
      auth.getByText("Sign in to review an external assistant authorization request."),
    ).toBeVisible();
    await auth.getByLabel("Email").fill(user.email);
    await auth.getByLabel("Password").fill("synthetic-fixture-only");
    await auth.getByRole("button", { name: "Sign in" }).click();
    await expect(auth.getByText("Registered fixture", { exact: false })).toBeVisible();
    const authorize = auth.getByRole("button", { name: "Authorize", exact: true });
    await expect(authorize).toBeDisabled();
    await auth.getByRole("checkbox", { name: /I approve ongoing access/ }).check();
    await authorize.click();
    await expect(auth).toHaveURL(redirect + "?code=" + "a".repeat(43) + "&state=fixture");
    assert.equal(approved, true);
    await guest.close();
    console.log(
      "PASS mobile sign-in, pending request continuity, explicit consent and registered callback with fixture services",
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
