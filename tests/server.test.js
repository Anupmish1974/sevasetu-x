"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

for (const k of ["GEMINI_API_KEY", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "SMS_ACCESS_PIN"]) delete process.env[k];
const { createServer } = require("../server.js");

let server, base;
const envFile = path.join(__dirname, "..", ".env");
let createdEnv = false;

test.before(async () => {
  if (!fs.existsSync(envFile)) { fs.writeFileSync(envFile, "GEMINI_API_KEY=secret-test-key\n"); createdEnv = true; }
  server = createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => { server.close(); if (createdEnv) fs.unlinkSync(envFile); });

const post = (p, body, headers = { "Content-Type": "application/json" }) =>
  fetch(base + p, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });

test("serves the app and security headers", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy"), /script-src 'self'/);
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.equal((await fetch(base + "/risk-engine.js")).status, 200);
});

test("never serves secrets or server source (v5 leaked /.env)", async () => {
  for (const p of ["/.env", "/server.js", "/package.json", "/tests/server.test.js", "/..%2f..%2fetc%2fpasswd", "/%2e%2e/%2e%2e/etc/passwd"]) {
    const r = await fetch(base + p);
    assert.notEqual(r.status, 200, p);
    assert.ok(!(await r.text()).includes("secret-test-key"), p);
  }
});

test("malformed URL returns 400 instead of crashing (v5 crashed)", async () => {
  const r = await fetch(base + "/%E0%A4%A");
  assert.equal(r.status, 400);
  assert.equal((await fetch(base + "/api/health")).status, 200);
});

test("API rejects non-JSON (CSRF via HTML form) and cross-origin calls", async () => {
  assert.equal((await post("/api/ai-summary", "{}", { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post("/api/ai-summary", {}, { "Content-Type": "application/json", Origin: "https://evil.example" })).status, 403);
});

test("AI summary falls back to local rules when Gemini is not configured", async () => {
  const r = await post("/api/ai-summary", { vitals: { bpSys: 146, bpDia: 91, sugar: 138 }, missedDoses: ["Metformin"], checkIn: "thakan" });
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.equal(d.provider, "local-fallback");
  assert.equal(d.level, "WATCH");
});

test("red flags bypass the LLM with fixed emergency wording", async () => {
  const d = await (await post("/api/ai-summary", { vitals: { bpSys: 120, bpDia: 80, sugar: 100 }, checkIn: "seene mein dard" })).json();
  assert.equal(d.provider, "safety-rule");
  assert.match(d.summary, /112/);
});

test("SMS reports not-configured; oversized bodies rejected", async () => {
  const r = await post("/api/send-sms", { to: "+919876543210", message: "hello", consent: true, accessPin: "x" });
  assert.equal(r.status, 503);
  const big = await post("/api/ai-summary", { checkIn: "x".repeat(20000) });
  assert.equal(big.status, 413);
});

test("family live-sync: device A pushes, device B pulls the same state", async () => {
  const code = "TEST42";
  const st = { medicines: [{ id: "m1", name: "Amlodipine 5mg", takenOn: "2026-12-05" }], vitals: { bpSys: 150 } };
  const miss = await (await post("/api/family/pull", { code })).json();
  assert.equal(miss.found, false);
  const pushed = await post("/api/family/push", { code, version: 1000, state: st });
  assert.equal(pushed.status, 200);
  const got = await (await post("/api/family/pull", { code })).json();
  assert.equal(got.found, true);
  assert.equal(got.state.vitals.bpSys, 150);
  // an older write must not overwrite a newer one
  await post("/api/family/push", { code, version: 500, state: { vitals: { bpSys: 99 } } });
  assert.equal((await (await post("/api/family/pull", { code })).json()).state.vitals.bpSys, 150);
});

test("family sync rejects bad codes and non-JSON", async () => {
  assert.equal((await post("/api/family/pull", { code: "12" })).status, 400);
  assert.equal((await post("/api/family/push", { code: "ABC123", version: 1 })).status, 400);
  assert.equal((await post("/api/family/pull", "x=1", { "Content-Type": "text/plain" })).status, 415);
});
