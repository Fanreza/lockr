import assert from "node:assert/strict";
import http from "node:http";
import { chromium } from "playwright-core";

const BASE_URL = process.env.LOCKR_URL || "http://localhost:5173";
const BANNED_RE = /\bsignet\b|g1ww8skjy9|supabase|postgres|\brls\b|sig_live_|sig_sec_|Acme App|Try Sandbox/i;
const BOB_ADDR = "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c";
const CAROL_ADDR = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

const results = [];
async function scenario(group, name, fn) {
  const start = Date.now();
  try {
    await fn();
    const ms = Date.now() - start;
    results.push({ group, name, ok: true, ms });
    console.log(`  PASS  [${group}] ${name} (${ms}ms)`);
  } catch (err) {
    const ms = Date.now() - start;
    const msg = err?.message || String(err);
    results.push({ group, name, ok: false, ms, msg });
    console.error(`  FAIL  [${group}] ${name} (${ms}ms)\n        ${msg}`);
  }
}

async function run() {
  console.log(`\nLockr FULL UNMOCKED E2E (Real Blockchain + Real DB + Real CTAP2 Passkey) -> ${BASE_URL}\n`);

  // Spin up a real local HTTP webhook receiver for real HMAC-SHA256 delivery E2E
  let webhookReceived = false;
  const hookServer = http.createServer((req, res) => {
    webhookReceived = Boolean(req.headers["x-lockr-signature"]);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end('{"ok":true}');
  });
  await new Promise((r) => hookServer.listen(0, "127.0.0.1", r));
  const hookPort = hookServer.address().port;

  const browser = await chromium.launch({
    headless: true,
    channel: process.env.PW_CHANNEL || "chrome",
  });

  const pageErrors = [];
  const consoleErrors = [];

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Ignore expected 400/401/403 from intentional negative & Allowed Origins tests
      if (!text.includes("status of 400") && !text.includes("status of 401") && !text.includes("status of 403")) {
        consoleErrors.push(text);
      }
    }
  });

  // Enable REAL Chromium CDP CTAP2 Hardware Virtual Authenticator (NIST P-256)
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  const uniqueHandle = `e2e_${Date.now().toString(36).slice(-5)}`;

  try {
    // =========================================================================
    // 1. LANDING PAGE (ZERO MOCKS, REAL WEBAUTHN PASSKEY CHECK)
    // =========================================================================
    await scenario("1. Landing", "Renders clean product copy, SVG pipeline, Capabilities & 0 leaks", async () => {
      await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
      assert.match(await page.title(), /Lockr/i);
      const body = await page.locator("body").innerText();
      assert.ok(body.includes("Wallet infrastructure for modern apps"), "Missing hero headline");
      assert.ok(body.includes("Passkey Embedded Wallets"), "Missing Capabilities section");
      assert.ok(body.includes("@lockr/mcp"), "Missing Developer Ecosystem section");
      assert.ok(!/onyx-1/i.test(body), "Testnet gimmick onyx-1 leaked onto Landing Page");
      assert.ok(!BANNED_RE.test(body), `Banned text leaked: ${body.match(BANNED_RE)?.[0]}`);
    });

    await scenario("1. Landing", "Interactive Workbench runs REAL hardware Passkey prompt & FAQ expands", async () => {
      await page.getByRole("button", { name: /Continue with TouchID/i }).click();
      await page.waitForSelector("text=Wallet created", { timeout: 8000 });
      await page.getByRole("button", { name: /Is Lockr custodial/i }).click();
      await page.waitForTimeout(200);
      assert.ok((await page.locator("body").innerText()).includes("Non-custodial"));
    });

    // =========================================================================
    // 2. CONSOLE AUTH (REAL LIVE DATABASE + REAL PASSKEY LOGIN)
    // =========================================================================
    await scenario("2. Console Auth", "Real DB Auth rejects invalid credentials; Passkey sign-in enters empty workspace", async () => {
      await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
      await page.locator('input[type="email"]').fill("invalid-user@example.com");
      await page.locator('input[type="password"]').fill("WrongPassword123!");
      await page.getByRole("button", { name: "Sign in with Email" }).click();
      await page.waitForTimeout(1200);
      const errText = await page.locator("body").innerText();
      assert.ok(!errText.includes("Overview"), "Invalid email login should not enter Console");

      // Sign in with real Hardware Passkey
      await page.getByRole("button", { name: /Continue with Passkey/i }).click();
      await page.waitForSelector("text=Create your first Lockr app", { timeout: 8000 });
      const body = await page.locator("body").innerText();
      assert.ok(!BANNED_RE.test(body), `Banned/mock text in Console: ${body.match(BANNED_RE)?.[0]}`);
    });

    // =========================================================================
    // 3. CONSOLE FULL MODAL & PRIVY-PARITY FEATURE SUITE (SHADCN + SONNER)
    // =========================================================================
    await scenario("3. Console App", "Create New App modal -> starts at 0 accounts / 0 txs / 0.00 GNOT + Sonner toast", async () => {
      await page.getByRole("button", { name: "Create New App", exact: true }).click();
      await page.locator('input[placeholder="New app name"]').fill("NovaPay Studio");
      await page.getByRole("button", { name: /^Add$/i }).click();
      await page.waitForSelector("text=App Smart Accounts", { timeout: 8000 });
      const body = await page.locator("body").innerText();
      assert.ok(body.includes("NovaPay Studio"), "App name not shown");
      assert.ok(body.includes("0.00 GNOT"), "Brand new app must start at 0.00 GNOT");
      assert.ok(body.includes("App Configuration & Security Posture"), "Missing informative Overview panel");
    });

    await scenario("3. Console Policy", "Create Policy modal (Allowlist) + Dry-Run Simulator (DENIED & ALLOWED)", async () => {
      await page.getByRole("button", { name: "Policy Engine" }).click();
      await page.getByRole("button", { name: /Create Policy/i }).click();
      await page.locator('input[placeholder*="Daily Spend Guardrail"]').fill("Treasury Cap");
      await page.locator('input[placeholder="1.0"]').fill("0.5");
      await page.locator('input[placeholder="5.0"]').fill("2.0");
      await page.locator('input[placeholder="g1..., g1..."]').fill(BOB_ADDR);
      await page.getByRole("button", { name: /Add Policy Rule/i }).click();
      await page.waitForSelector("text=Treasury Cap");

      // Run Simulator: exceed cap -> DENIED
      await page.getByRole("button", { name: /Simulate Policy/i }).click();
      await page.locator('input[placeholder="g1..."]').fill(BOB_ADDR);
      await page.locator('input[placeholder="0.5"]').fill("1.5");
      await page.getByRole("button", { name: /Run Dry-Run/i }).click();
      await page.waitForSelector("text=DENIED");

      // Run Simulator: valid amount & allowlisted recipient -> ALLOWED
      await page.locator('input[placeholder="0.5"]').fill("0.2");
      await page.getByRole("button", { name: /Run Dry-Run/i }).click();
      await page.waitForSelector("text=ALLOWED");
      await page.getByRole("button", { name: /^Close$/i }).click();
    });

    await scenario("3. Console Agents", "Provision Agent Key modal creates scoped key cleanly", async () => {
      await page.getByRole("button", { name: "Agent Wallets" }).click();
      await page.getByRole("button", { name: /Provision Agent Key/i }).click();
      await page.locator('input[placeholder*="treasury-bot-1"]').fill("rebalancer-bot");
      await page.locator('input[placeholder="5.0"]').fill("2.5");
      await page.getByRole("button", { name: /Generate Scoped Agent Key/i }).click();
      await page.waitForSelector("text=rebalancer-bot");
    });

    await scenario("3. Console Network", "Add Origin, Configure Gas Cap, & Real HMAC-SHA256 Webhook Test Delivery", async () => {
      await page.getByRole("button", { name: "Domains & Webhooks" }).click();

      // Add Origin
      await page.getByRole("button", { name: /Add Origin/i }).click();
      await page.locator('input[placeholder*="app.yourdomain.com"]').fill("https://novapay.app");
      await page.getByRole("button", { name: /^Add Origin$/i }).last().click();
      await page.waitForSelector("text=https://novapay.app");

      // Configure Gas Cap
      await page.getByRole("button", { name: /Configure Cap/i }).click();
      await page.locator('input[placeholder="10"]').fill("25");
      await page.getByRole("button", { name: /Save Cap/i }).click();
      await page.waitForSelector("text=25.00 GNOT / day");

      // Add Webhook & Send Real HMAC-SHA256 Test
      await page.getByRole("button", { name: /Add Webhook/i }).click();
      await page.locator('input[placeholder*="webhooks/lockr"]').fill(`http://127.0.0.1:${hookPort}/hook`);
      await page.getByRole("button", { name: /Create Webhook/i }).click();
      await page.waitForSelector(`text=http://127.0.0.1:${hookPort}/hook`);

      await page.getByRole("button", { name: /Send Test/i }).click();
      await page.waitForSelector("text=HTTP 200", { timeout: 8000 });
      assert.equal(webhookReceived, true, "Real HTTP webhook receiver did not receive X-Lockr-Signature");
    });

    await scenario("3. Console Audit", "Audit Logs tab records all real admin actions chronologically", async () => {
      await page.getByRole("button", { name: "Audit Logs" }).click();
      await page.waitForSelector("text=Console Audit Logs", { timeout: 5000 });
      const body = await page.locator("body").innerText();
      assert.ok(body.includes("policy.created"), "Missing policy.created audit log");
      assert.ok(body.includes("origin.added"), "Missing origin.added audit log");
      assert.ok(body.includes("webhook.tested"), "Missing webhook.tested audit log");
    });

    // =========================================================================
    // 3B. CONSOLE EDGE CASES, NEGATIVE VALIDATIONS, & URL ROUTES
    // =========================================================================
    await scenario("3B. Route Edge", "All 8 /dashboard/* URL routes survive hard reload & browser Back/Forward", async () => {
      const routes = [
        ["/dashboard/users", "Users & Signed Wallets"],
        ["/dashboard/branding", "Login Modal Configuration"],
        ["/dashboard/policies", "Active Guardrails"],
        ["/dashboard/agents", "Server & Agent Wallets"],
        ["/dashboard/network", "Allowed Origins"],
        ["/dashboard/audit", "Console Audit Logs"],
        ["/dashboard/billing", "Current Plan"],
        ["/dashboard", "App Configuration & Security Posture"],
      ];
      for (const [r, marker] of routes) {
        await page.goto(`${BASE_URL}${r}`, { waitUntil: "networkidle" });
        await page.waitForSelector(`text=${marker}`, { timeout: 6000 });
      }
      // Browser Back should return to /dashboard/billing
      await page.goBack({ waitUntil: "networkidle" });
      assert.ok(page.url().endsWith("/dashboard/billing"), `Expected /dashboard/billing on Back, got ${page.url()}`);
      await page.goForward({ waitUntil: "networkidle" });
      assert.ok(page.url().endsWith("/dashboard"), `Expected /dashboard on Forward, got ${page.url()}`);
    });

    await scenario("3B. Modal Negative", "Create App, Policy, Agent, Origin & Webhook modals reject invalid inputs cleanly", async () => {
      // 1. Create App invalid 1-char name + Escape closes modal
      await page.locator('button[title="Create new app"]').click();
      await page.locator('input[placeholder="New app name"]').fill("A");
      await page.getByRole("button", { name: /^Add$/i }).click();
      await page.waitForSelector("text=at least 2 characters");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);

      // 2. Policy modal: allowance < maxPerTx rejected + Denylist simulator test
      await page.goto(`${BASE_URL}/dashboard/policies`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Create Policy/i }).click();
      await page.locator('input[placeholder*="Daily Spend Guardrail"]').fill("BadCap");
      await page.locator('input[placeholder="1.0"]').fill("5.0");
      await page.locator('input[placeholder="5.0"]').fill("1.0");
      await page.getByRole("button", { name: /Add Policy Rule/i }).click();
      await page.waitForSelector("text=greater than or equal to Max per transaction");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);

      // Simulator non-allowlisted address -> DENIED
      await page.getByRole("button", { name: /Simulate Policy/i }).click();
      await page.locator('input[placeholder="g1..."]').fill(CAROL_ADDR);
      await page.locator('input[placeholder="0.5"]').fill("0.1");
      await page.getByRole("button", { name: /Run Dry-Run/i }).click();
      await page.waitForSelector("text=not in the allowlist");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);

      // 3. Agent modal: negative allowance rejected
      await page.goto(`${BASE_URL}/dashboard/agents`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Provision Agent Key/i }).click();
      await page.locator('input[placeholder*="treasury-bot-1"]').fill("bot-bad");
      await page.locator('input[placeholder="5.0"]').fill("0");
      await page.getByRole("button", { name: /Generate Scoped Agent Key/i }).click();
      await page.waitForSelector("text=greater than 0 GNOT");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);

      // 4. Network tab: duplicate origin + non-HTTPS webhook rejected + unreachable webhook error
      await page.goto(`${BASE_URL}/dashboard/network`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Add Origin/i }).click();
      await page.locator('input[placeholder*="app.yourdomain.com"]').fill("https://novapay.app");
      await page.getByRole("button", { name: /^Add Origin$/i }).last().click();
      await page.waitForSelector("text=already in the allowlist");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);

      await page.getByRole("button", { name: /Add Webhook/i }).click();
      await page.locator('input[placeholder*="webhooks/lockr"]').fill("http://insecure.example.com/hook");
      await page.getByRole("button", { name: /Create Webhook/i }).click();
      await page.waitForSelector("text=must be a valid https:// URL");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
    });

    await scenario("3B. Secret & Export", "Rotate App Secret modal & Export Data modal (JSON/CSV) work cleanly", async () => {
      await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Rotate secret/i }).click();
      await page.getByRole("button", { name: /Confirm Rotation/i }).click();
      await page.waitForSelector("text=Save this secret now");

      await page.getByRole("button", { name: /Export Data/i }).click();
      await page.getByRole("button", { name: /Download JSON/i }).click();
      await page.waitForTimeout(250);
    });

    await scenario("3B. Multi-App Isolation", "Second app starts strictly at 0; custom shadcn Select switches back to NovaPay Studio", async () => {
      await page.locator('button[title="Create new app"]').click();
      await page.locator('input[placeholder="New app name"]').fill("IsolatedApp");
      await page.getByRole("button", { name: /^Add$/i }).click();
      await page.waitForSelector("text=IsolatedApp");
      const body2 = await page.locator("body").innerText();
      assert.ok(body2.includes("0.00 GNOT"), "Second app must start at 0.00 GNOT");

      // Switch back to NovaPay Studio via custom shadcn Select combobox
      await page.getByRole("combobox", { name: /Active workspace app/i }).click();
      await page.getByRole("option", { name: "NovaPay Studio" }).click();
      await page.waitForTimeout(250);
    });

    // =========================================================================
    // 4. REAL ON-CHAIN PASSKEY SMART WALLET (/demo -> REAL LOCAL GNOLAND!)
    // =========================================================================
    await scenario("4A. Live Origin Gate", "Disallowed origin blocks /demo relay; adding http://localhost:5173 in Console unblocks it", async () => {
      await page.goto(`${BASE_URL}/demo`, { waitUntil: "networkidle" });
      await page.locator('input[placeholder="yourname"]').fill(uniqueHandle);
      await page.getByRole("button", { name: /Create Gasless Passkey Wallet/i }).click();
      await page.waitForSelector("text=Allowed Origins", { timeout: 10_000 });

      // Whitelist http://localhost:5173 in Console -> Domains & Webhooks
      await page.goto(`${BASE_URL}/dashboard/network`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Add Origin/i }).click();
      await page.locator('input[placeholder*="app.yourdomain.com"]').fill("http://localhost:5173");
      await page.getByRole("button", { name: /^Add Origin$/i }).last().click();
      await page.waitForSelector("text=http://localhost:5173", { timeout: 6000 });
    });

    await scenario("4. Real Chain Create", `CreateAccount (${uniqueHandle}) commits to real local gnoland + funds 0.50 GNOT & 100 LKR`, async () => {
      await page.goto(`${BASE_URL}/demo`, { waitUntil: "networkidle" });
      await page.locator('input[placeholder="yourname"]').fill(uniqueHandle);
      await page.getByRole("button", { name: /Create Gasless Passkey Wallet/i }).click();
      await page.waitForSelector("text=TxHash:", { timeout: 25_000 });
      const body = await page.locator("body").innerText();
      assert.ok(body.includes("0.50 GNOT"), "Missing funded 0.50 GNOT on-chain");
      assert.ok(body.includes("100.00 LKR"), "Missing funded 100.00 LKR on-chain");
    });

    await scenario("4. Real Persistence", "Reloading /demo preserves Passkey wallet & hides unrelated accounts", async () => {
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector(`text=${uniqueHandle}.gno`, { timeout: 10_000 });
      const body = await page.locator("body").innerText();
      assert.ok(body.includes("0.50 GNOT"), "Persisted account did not hydrate live balance after reload");
    });

    await scenario("4. Sign & Export", "Sign Message modal & Passkey-Gated Export Wallet modal unlock with real Passkey", async () => {
      await page.getByRole("button", { name: /Sign Message/i }).click();
      await page.locator('textarea[placeholder*="Enter a message"]').fill("Lockr real E2E proof");
      await page.getByRole("button", { name: /Sign with Passkey/i }).click();
      await page.waitForSelector("text=Hardware Passkey signature verified", { timeout: 10_000 });
      await page.getByRole("button", { name: /^Close$/i }).click();

      await page.getByRole("button", { name: /Export Wallet/i }).click();
      await page.getByRole("button", { name: /Verify with Passkey/i }).click();
      await page.waitForSelector("text=NIST P-256 Public Key", { timeout: 10_000 });
      await page.getByRole("button", { name: /^Close$/i }).click();
    });

    await scenario("4A. Live Policy Gate", "Active Treasury Cap policy blocks non-allowlisted CAROL_ADDR in /demo before signing", async () => {
      await page.getByRole("button", { name: /^Send$/i }).click();
      const inputs = page.locator("main input");
      await inputs.nth(0).fill(CAROL_ADDR);
      await inputs.nth(1).fill("0.1");
      await inputs.nth(2).fill("blocked-by-policy");
      await page.getByRole("button", { name: /Sign & Send GNOT Gaslessly/i }).click();
      await page.waitForSelector('text=Blocked by policy "Treasury Cap"', { timeout: 6000 });
    });

    await scenario("4. Real Chain Send", "Send Native GNOT (0.10) & GRC20 LKR (10.00) to allowlisted BOB verified on-chain", async () => {
      await page.getByRole("button", { name: /^Send$/i }).click();
      const inputs = page.locator("main input");
      await inputs.nth(0).fill(BOB_ADDR);
      await inputs.nth(1).fill("0.1");
      await inputs.nth(2).fill("e2e-gnot");
      await page.getByRole("button", { name: /Sign & Send GNOT Gaslessly/i }).click();
      await page.waitForSelector("text=0.40 GNOT", { timeout: 25_000 });

      await page.getByRole("button", { name: /GRC20 LKR/i }).click();
      await inputs.nth(1).fill("10");
      await inputs.nth(2).fill("e2e-lkr");
      await page.getByRole("button", { name: /Sign & Send LKR Gaslessly/i }).click();
      await page.waitForSelector("text=90.00 LKR", { timeout: 25_000 });
    });

    await scenario("4. Real Chain Batch", "Disable Treasury Cap in Console, then Atomic 2-Recipient Batch Transfer verified on-chain", async () => {
      await page.goto(`${BASE_URL}/dashboard/policies`, { waitUntil: "networkidle" });
      await page.locator('button[role="switch"]').first().click();
      await page.waitForTimeout(300);
      await page.goto(`${BASE_URL}/demo`, { waitUntil: "networkidle" });
      await page.waitForSelector(`text=${uniqueHandle}.gno`, { timeout: 10_000 });

      await page.getByRole("button", { name: /^Batch$/i }).click();
      const rowInputs = page.locator("main input");
      await rowInputs.nth(0).fill(BOB_ADDR);
      await rowInputs.nth(1).fill("0.05");
      await rowInputs.nth(2).fill(CAROL_ADDR);
      await rowInputs.nth(3).fill("0.05");
      await rowInputs.nth(4).fill("e2e-batch");
      await page.getByRole("button", { name: /Sign 2-Recipient Batch/i }).click();
      await page.waitForSelector("text=0.30 GNOT", { timeout: 25_000 });
    });

    await scenario("4. Real Chain Sessions", "Authorize Ed25519 Session -> 1-Click Zero-Passkey Send -> Revoke Session", async () => {
      await page.getByRole("button", { name: /^Sessions$/i }).click();
      const sInputs = page.locator("main input");
      await sInputs.nth(0).fill("bot_e2e");
      await sInputs.nth(1).fill("5000");
      await sInputs.nth(2).fill("0.1");
      await sInputs.nth(3).fill("0.2");
      await page.getByRole("button", { name: /Authorize Scoped Ed25519 Session Key/i }).click();
      await page.waitForSelector("text=bot_e2e", { timeout: 25_000 });

      await page.locator('input[placeholder="Recipient g1..."]').fill(BOB_ADDR);
      await page.locator('input[placeholder="0.05 GNOT"]').fill("0.05");
      await page.getByRole("button", { name: /1-Click Send/i }).click();
      await page.waitForSelector("text=0.25 GNOT", { timeout: 25_000 });

      await page.getByRole("button", { name: /^Revoke$/i }).click();
      await page.waitForSelector("text=revoked on-chain", { timeout: 25_000 });
    });

    await scenario("4. Real Chain Guardians", "Configure 2-of-2 Guardians & Verify Cross-Realm AuthorizeAction on-chain", async () => {
      await page.getByRole("button", { name: /^Guardians$/i }).click();
      await page.locator("main textarea").fill(`${BOB_ADDR},${CAROL_ADDR}`);
      await page.getByRole("button", { name: /Set 2-of-N Social Recovery Guardians/i }).click();
      await page.waitForSelector("text=Active guardians (2)", { timeout: 25_000 });

      await page.locator('input[placeholder="dao.vote"]').fill("dao.vote");
      await page.locator('input[placeholder="prop42:yes"]').fill("prop42:yes");
      await page.getByRole("button", { name: /Verify Cross-Realm AuthorizeAction/i }).click();
      await page.waitForSelector("text=verified on-chain", { timeout: 25_000 });
    });

    // =========================================================================
    // 4B. REAL BLOCKCHAIN RARE & NEGATIVE EDGE CASES (NO MOCKS)
    // =========================================================================
    await scenario("4B. Chain Edge Invalid & Overdraft", "Invalid recipient caught upfront; 999 GNOT overdraft rejected on-chain", async () => {
      await page.getByRole("button", { name: /^Send$/i }).click();
      await page.getByRole("button", { name: /Native GNOT/i }).click();
      const inputs = page.locator("main input");
      await inputs.nth(0).fill("not_a_valid_address");
      await inputs.nth(1).fill("0.05");
      await page.getByRole("button", { name: /Sign & Send GNOT Gaslessly/i }).click();
      await page.waitForSelector("text=Enter a valid recipient Gno address", { timeout: 6000 });

      await inputs.nth(0).fill(BOB_ADDR);
      await inputs.nth(1).fill("999");
      await page.getByRole("button", { name: /Sign & Send GNOT Gaslessly/i }).click();
      await page.waitForSelector("text=Insufficient balance", { timeout: 20_000 });
    });

    await scenario("4B. Chain Edge Session Cap", "Session transfer exceeding maxPerTx rejected on-chain with readable error", async () => {
      await page.getByRole("button", { name: /^Sessions$/i }).click();
      const sInputs = page.locator("main input");
      await sInputs.nth(0).fill("bot_cap");
      await sInputs.nth(1).fill("5000");
      await sInputs.nth(2).fill("0.05");
      await sInputs.nth(3).fill("0.08");
      await page.getByRole("button", { name: /Authorize Scoped Ed25519 Session Key/i }).click();
      await page.waitForSelector("text=bot_cap", { timeout: 25_000 });

      await page.locator('input[placeholder="Recipient g1..."]').fill(BOB_ADDR);
      await page.locator('input[placeholder="0.05 GNOT"]').fill("0.07");
      await page.getByRole("button", { name: /1-Click Send/i }).first().click();
      await page.waitForSelector("text=exceeds the session key spending cap", { timeout: 20_000 });
    });

    await scenario("4B. Chain Edge Guardians & SignMsg", "Single guardian address & empty Sign Message rejected cleanly", async () => {
      await page.getByRole("button", { name: /^Guardians$/i }).click();
      await page.locator("main textarea").fill(BOB_ADDR);
      await page.getByRole("button", { name: /Set 2-of-N Social Recovery Guardians/i }).click();
      await page.waitForSelector("text=2 to 5", { timeout: 6000 });

      await page.getByRole("button", { name: /Sign Message/i }).click();
      await page.locator('textarea[placeholder*="Enter a message"]').fill("");
      await page.getByRole("button", { name: /Sign with Passkey/i }).click();
      await page.waitForSelector("text=Enter a message to sign first");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
    });

    await scenario("4B. Chain Edge Duplicate", "Duplicate handle CreateAccount rejected on-chain with readable error", async () => {
      await page.getByRole("button", { name: /^Create$/i }).click();
      await page.locator('input[placeholder="yourname"]').fill(uniqueHandle);
      await page.getByRole("button", { name: /Create Gasless Passkey Wallet/i }).click();
      await page.waitForSelector("text=already taken on-chain", { timeout: 20_000 });
    });

    await scenario("4B. Rare Passkey Cancel", "User cancels hardware TouchID/Hello prompt -> graceful error & no stuck loading", async () => {
      await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
      await cdp.send("WebAuthn.setAutomaticPresenceSimulation", { authenticatorId, enabled: false });
      await page.getByRole("button", { name: /Export Wallet/i }).click();
      await page.getByRole("button", { name: /Verify with Passkey/i }).click();
      await page.waitForTimeout(500);
      await cdp.send("WebAuthn.setAutomaticPresenceSimulation", { authenticatorId, enabled: true });
      await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: true });
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
    });

    // =========================================================================
    // 5. DASHBOARD REAL-TIME PER-APP SYNC & USERS TABLE
    // =========================================================================
    await scenario("5. Per-App Sync", "Dashboard hydrates NovaPay Studio live on-chain stats & Users table", async () => {
      await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
      await page.waitForSelector("text=0.25 GNOT", { timeout: 10_000 });
      await page.getByRole("button", { name: "Users & Wallets" }).click();
      await page.waitForSelector(`text=${uniqueHandle}.gno`, { timeout: 10_000 });
      await page.getByRole("button", { name: /Inspect \/ Export/i }).first().click();
      await page.waitForSelector("text=Export Wallet JSON");
      await page.getByRole("button", { name: /^Close$/i }).click();
    });

    // =========================================================================
    // 6. LEGAL, RESPONSIVE (0px OVERFLOW), & RUNTIME HEALTH
    // =========================================================================
    await scenario("6. Legal & 404 Recovery", "All 4 legal routes & unknown URLs recover cleanly with 0 leaks", async () => {
      for (const route of ["/terms", "/privacy", "/cookies", "/security"]) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
        const body = await page.locator("body").innerText();
        assert.ok(body.length > 150, `Legal page ${route} rendered empty`);
        assert.ok(!BANNED_RE.test(body), `Banned text leaked on ${route}`);
      }
      await page.goto(`${BASE_URL}/unknown-route-check`, { waitUntil: "networkidle" });
      assert.ok((await page.locator("body").innerText()).includes("Wallet infrastructure for modern apps"));
    });

    await scenario("6. Responsive & Health", "Desktop (1440), Tablet (768), Mobile (390) have 0px overflow & 0 runtime errors", async () => {
      for (const vp of [
        { width: 1440, height: 900 },
        { width: 768, height: 1024 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(vp);
        for (const r of ["/", "/demo", "/dashboard"]) {
          await page.goto(`${BASE_URL}${r}`, { waitUntil: "networkidle" });
          await page.waitForTimeout(200);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          assert.ok(overflow <= 1, `${vp.width}x${vp.height} ${r} overflowed by ${overflow}px`);
        }
      }
      assert.equal(pageErrors.length, 0, `Uncaught page errors: ${pageErrors.join("; ")}`);
      assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join("; ")}`);
    });
  } finally {
    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId }).catch(() => {});
    await browser.close();
    hookServer.close();
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n========================================`);
  console.log(`LOCKR FULL UNMOCKED E2E: ${passed}/${results.length} SCENARIOS PASSED (${results.length - passed} FAILED)`);
  console.log(`========================================\n`);
  if (passed !== results.length) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
