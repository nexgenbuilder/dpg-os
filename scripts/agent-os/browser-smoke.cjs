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
    const fieldLists = [];
    const movements = [];
    let fulfillment;
    const scoped = new Set();
    let role = "owner_admin";
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.origin === origin) return route.continue();
      if (u.origin !== "http://127.0.0.1:54321") return route.abort();
      const p = u.pathname;
      let data = [];
      if (p.endsWith("/crew_map_sites"))
        data = [
          {
            id: "p1",
            city: "Lafayette",
            property_id: "fixture-property",
            status: "ACTIVE",
            latitude: null,
            longitude: null,
            revision: 0,
          },
        ];
      if (p.endsWith("/projects"))
        data = [
          { id: "p1", name: "Cedar Court", project_code: "DEMO-P-001", status: "ACTIVE" },
          { id: "p2", name: "Oak Lane" },
        ];
      if (p.endsWith("/projects") && u.searchParams.has("id"))
        data = [
          {
            id: "p1",
            name: "Cedar Court",
            status: "ACTIVE",
            project_code: "DEMO-001",
            progress_percent: 0,
          },
        ];
      if (u.searchParams.get("project_id") === "eq.p1") scoped.add(p.split("/").pop());
      if (p.endsWith("/work_orders"))
        data = [
          {
            id: "o1",
            project_id: "p1",
            title: "Rear terrace",
            work_order_number: "WO-001",
            status: "draft",
            assigned_to: null,
            due_date: "2026-12-14",
          },
          {
            id: "o2",
            project_id: "p2",
            title: "Pool",
            work_order_number: "WO-002",
            status: "draft",
          },
        ];
      if (p.endsWith("/material_lists")) {
        if (route.request().method() === "POST")
          fieldLists.push({
            ...route.request().postDataJSON(),
            stage: "draft",
            selection_revision: 0,
            id: "l1",
            material_list_items: [],
          });
        if (route.request().method() === "PATCH")
          Object.assign(fieldLists[0], route.request().postDataJSON());
        data = u.searchParams.has("id") ? fieldLists[0] : fieldLists;
      }
      if (p.endsWith("/material_list_items") && route.request().method() === "POST")
        fieldLists[0].material_list_items.push(
          ...route
            .request()
            .postDataJSON()
            .map((item) => ({ ...item, choice_revision: 0, alternatives: [] })),
        );
      if (p.endsWith("/material_list_items") && route.request().method() === "PATCH") {
        const item = fieldLists[0].material_list_items.find(
          (x) => u.searchParams.get("id") === "eq." + x.id,
        );
        assert.equal(u.searchParams.get("choice_revision"), "eq." + item.choice_revision);
        Object.assign(item, route.request().postDataJSON());
        item.choice_revision++;
        fieldLists[0].selection_revision++;
        if (item.selected_option) {
          const choice = item.alternatives[item.selected_option - 1];
          item.spec = choice.label + " · SKU " + choice.sku;
          item.vendor_name = choice.supplier;
        }
        data = { id: item.id };
      }
      if (p.endsWith("/record_field_fulfillment")) {
        const input = route.request().postDataJSON();
        assert.equal(input.p_item, fieldLists[0].material_list_items[0].id);
        assert.equal(input.p_review, "Demo approval");
        assert.equal(input.p_revision, movements.length);
        movements.unshift({
          revision: movements.length + 1,
          kind: input.p_kind,
          quantity: input.p_quantity,
          reference: input.p_reference,
          recorded_at: "2026-12-12T19:45:00Z",
        });
        const count = (k) =>
          movements.filter((e) => e.kind === k).reduce((n, e) => n + Number(e.quantity), 0);
        const [r, o, d, t, c] = ["request", "ordered", "received", "returned", "credited"].map(
          count,
        );
        fulfillment = {
          revision: movements.length,
          recent: movements,
          requested: String(r),
          ordered: String(o),
          received: String(d),
          returned: String(t),
          credited: String(c),
          awaiting_order: String(r - o),
          awaiting_delivery: String(o - d),
          net_received: String(d - t),
          awaiting_credit: String(t - c),
        };
        data = fulfillment;
      }
      if (p.endsWith("/field_supply_plan")) {
        const list = fieldLists[0];
        assert.equal(route.request().postDataJSON().p_list, list.id);
        data = list.material_list_items.map((item, index) => ({
          item_id: item.id,
          list_id: list.id,
          unit: item.unit,
          required: String(item.quantity),
          ...(index === 0
            ? {
                status: "packaged",
                vendor: "Supplier B",
                material: "Stone",
                sku: "B2",
                purchase_quantity: "60",
                purchase_unit: "BOX",
                units_per_pack: "10",
                surplus: "0",
                source_review: "Demo approval",
                fulfillment,
              }
            : { status: "supplier_missing" }),
        }));
      }
      if (p === "/auth/v1/user") data = user;
      if (p.endsWith("/profiles") && u.searchParams.has("id"))
        data = {
          email: user.email,
          full_name: "Synthetic owner",
          tour_completed_at: "2026-01-01",
          is_active: true,
        };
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
        headers: {
          "content-range":
            Array.isArray(data) && data.length
              ? "0-" + (data.length - 1) + "/" + data.length
              : "*/0",
          "access-control-expose-headers": "content-range",
        },
      });
    });
    await page.setViewportSize({ width: 360, height: 840 });
    await page.goto(origin + "/os/work-orders");
    const click = async (name) => page.getByRole("button", { name, exact: true }).click();
    await page.getByLabel("Filter by project").selectOption("p1");
    await expect(page.getByText("Pool", { exact: true })).toHaveCount(0);
    await click("Create linked list");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Due date")).toHaveValue("2026-12-14");
    await click("Save draft");
    await click("Add materials");
    assert.equal(fieldLists[0].work_order_id, "o1");
    assert.equal(fieldLists[0].project_id, "p1");
    await click("Agent draft");
    await dialog.locator("textarea").fill('[{"name":"Ivory stone","unit":"sq ft","quantity":600}]');
    await click("Review materials");
    await expect(dialog.getByText("600 sq ft")).toBeVisible();
    assert.equal(fieldLists[0].material_list_items.length, 0);
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await click("Save 1 item");
    await expect(dialog).toHaveCount(0);
    await page.getByText("1 material line").click();
    await expect(page.getByText("Ivory stone")).toBeVisible();
    await click("Add materials");
    await dialog.getByLabel("Material", { exact: true }).fill("Sand");
    await dialog.getByLabel("Quantity").fill("2");
    await dialog.getByLabel("Unit").fill("bags");
    await click("Review materials");
    await click("Save 1 item");
    await expect(dialog).toHaveCount(0);
    assert.equal(fieldLists[0].material_list_items.length, 2);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.reload();
    await click("View lists");
    await page.getByText("2 material lines").click();
    await expect(page.getByText("Sand", { exact: true })).toBeVisible();
    await page.goto(origin + "/os/projects/p1?view=field");
    await expect(page.getByText("Rear terrace", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Filter by project")).toHaveCount(0);
    await expect(page.getByText("Pool", { exact: true })).toHaveCount(0);
    assert.ok(scoped.has("work_orders") && scoped.has("material_lists"));
    await click("New work order");
    await expect(dialog.getByRole("combobox", { name: "Project", exact: true })).toBeDisabled();
    await expect(dialog.getByRole("combobox", { name: "Project", exact: true })).toHaveValue("p1");
    await page.keyboard.press("Escape");
    await click("View lists");
    await page.getByText("2 material lines").click();
    await expect(page.getByText("Sand", { exact: true })).toBeVisible();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "project workspace overflow",
    );
    console.log("PASS project-scoped orders, linked materials and locked project");
    await page.getByRole("button", { name: "Add options" }).first().click();
    await dialog.getByText("Import an agent draft").click();
    await dialog.getByLabel("Option array").fill(
      JSON.stringify([
        { label: "Honed", supplier: "Supplier A", sku: "A1" },
        {
          label: "Brushed",
          supplier: "Supplier B",
          sku: "B2",
          client_cents: 450,
          source: "Demo quote",
        },
      ]),
    );
    await click("Replace form with draft");
    await click("Review options");
    await expect(dialog.getByText("Price pending")).toBeVisible();
    await expect(dialog.getByText(/2,700.00/)).toBeVisible();
    await click("Save options");
    await expect(dialog).toHaveCount(0);
    page.on("dialog", (prompt) => prompt.accept());
    await page.getByText("Record stage").click();
    await click("Ready for walkthrough");
    await expect(page.getByText(/Choose before signing/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Client signed" })).toHaveCount(0);
    await click("Choose finish");
    await dialog.getByText("Brushed", { exact: true }).click();
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await click("Record client choice");
    await click("Client signed");
    await page.getByText("Supplier handoff").click();
    const handoff = page.locator("details").filter({ hasText: "Supplier handoff" });
    await expect(handoff).toContainText("Brushed · SKU B2");
    await expect(handoff).not.toContainText("Supplier A");
    await expect(handoff).toContainText("60 BOX × 10 sq ft · Exact coverage");
    await expect(handoff).toContainText("1 matched · 1 to review");
    await expect(handoff).toContainText("Add a supplier");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log("PASS signed material packaging and unresolved supplier on mobile");
    async function record(label, ref, q) {
      const n = movements.length;
      await click(label);
      await dialog.getByLabel(/Quantity in BOX/).fill(q);
      await dialog.locator("input").last().fill(ref);
      await click("Review entry");
      await expect(dialog.getByText(ref, { exact: false })).toBeVisible();
      assert.equal(movements.length, n);
      await click("Save entry");
      await expect(dialog).toHaveCount(0);
      await expect(handoff).toContainText("Recent activity · " + (n + 1) + " of " + (n + 1));
    }
    await record("Draft request", "REQ-100", "60");
    await record("Record existing order", "PO-20", "60");
    await record("Record delivery", "DEL-1", "40");
    await expect(handoff).toContainText("Due on site20 BOX");
    await record("Record return", "RT-2", "3");
    await record("Record supplier credit", "CR-1", "2");
    await expect(handoff).toContainText("Credit due1 BOX");
    await expect(handoff).toContainText("Net delivered37 BOX");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log("PASS draft, order reference, partial delivery, return and credit on mobile");
    await expect(page.getByText("Add materials")).toHaveCount(0);
    console.log("PASS agent options, choice, sign-off and supplier handoff");
    await page.goto(origin + "/os/work-orders");
    role = "field";
    await page.reload();
    await expect(page.getByText("Rear terrace", { exact: true })).toBeVisible();
    await expect(page.getByText("Create linked list")).toHaveCount(0);
    role = "owner_admin";
    console.log("PASS linked draft, review, manual and agent lines, read-only access");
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
          await expect(page.getByRole("heading", { name: "Crew calendar" })).toBeVisible();
          const days = page.getByRole("button", { name: /^\d{4}-\d{2}-\d{2} · \d+ assigned$/ });
          await expect(days).toHaveCount(7);
          await page.getByRole("button", { name: "Month", exact: true }).click();
          await expect(days.nth(27)).toBeVisible();
          await days.nth(12).click();
          await page.getByRole("button", { name: "Week", exact: true }).click();
          await expect(days).toHaveCount(7);
          await page.getByRole("button", { name: "Add visit or delivery" }).click();
          await page.getByLabel("Job site", { exact: true }).selectOption("p1");
          await page.getByLabel("Supplier", { exact: true }).fill("Demo supplier");
          await page.getByLabel("Materials and order reference").fill("Demo stone");
          await page.getByLabel("Until", { exact: true }).fill("07:30");
          await expect(page.getByRole("button", { name: "Save plan", exact: true })).toBeDisabled();
          await page.getByLabel("Until", { exact: true }).fill("09:30");
          await expect(page.getByRole("button", { name: "Save plan", exact: true })).toBeEnabled();
          await page.getByRole("button", { name: "Discard", exact: true }).click();
          await page.getByRole("button", { name: /Job-site map/ }).click();
          await expect(page.getByText(/Approximate city center/)).toBeVisible();
          await page.getByRole("button", { name: "Plan crew here" }).click();
          await expect(page.getByLabel("Project for selected assignments")).toHaveValue("p1");
          await page.getByLabel("Employee name").fill("Synthetic crew");
          await page.getByLabel("Hourly wage (USD)").fill("25");
          await page.getByLabel("Employer costs (%)").fill("18");
          await expect(page.getByText("$29.50/hr", { exact: true })).toBeVisible();
          await page.getByLabel("Employer costs (%)").fill("101");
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
    for (const [route, heading] of [
      ["work-orders", "Work Orders & Material Lists"],
      ["payroll", "Payroll & workforce"],
      ["library", "Document Library"],
      ["messages", "Messages"],
    ]) {
      await page.goto(origin + "/os/" + route);
      if (route === "payroll")
        await expect(page).toHaveURL(origin + "/os/financials?view=workforce");
      await expect(page.getByRole("heading", { name: heading, exact: true }).first()).toBeVisible();
    }
    await page.getByRole("button", { name: "New conversation" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    console.log(
      "PASS recovered mobile work orders, payroll, document library and new conversation",
    );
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
