// SevaSetu X v7 — hardened local integration server (Node.js 20+, zero npm dependencies).
// API keys stay server-side. Hackathon prototype, not a clinical system.
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SevaRisk = require("./risk-engine.js");

const ROOT = __dirname;
const MAX_BODY = 16 * 1024; // JSON payloads are tiny; refuse anything bigger
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};
// Only these files are ever served. .env, server.js, package.json, tests etc. are never exposed.
const PUBLIC_FILES = new Set(["/index.html", "/styles.css", "/app.js", "/risk-engine.js", "/favicon.svg"]);

function loadDotEnv() {
  const file = path.join(ROOT, ".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
}

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "geolocation=(self), microphone=(self), camera=(self)",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; " +
    "connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"
};

function send(req, res, status, data, type = "application/json; charset=utf-8", cache = "no-store") {
  res.writeHead(status, { ...SECURITY_HEADERS, "Content-Type": type, "Cache-Control": cache });
  if (req.method === "HEAD") return res.end();
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) { req.destroy(); return; } // abusive upload: drop the connection
      if (size <= MAX_BODY) chunks.push(chunk);         // otherwise drain, then answer 413 cleanly
    });
    req.on("end", () => {
      if (size > MAX_BODY) return reject(Object.assign(new Error("Request too large"), { status: 413 }));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(Object.assign(new Error("Invalid JSON body"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

// --- simple sliding-window rate limiter (per IP, per route) ---
const buckets = new Map();
function allow(key, limit, windowMs) {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) { buckets.set(key, recent); return false; }
  recent.push(now);
  buckets.set(key, recent);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, list] of buckets) if (!list.some((t) => now - t < 15 * 60 * 1000)) buckets.delete(k);
}, 5 * 60 * 1000).unref();

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// Blocks cross-site form posts (CSRF) and non-JSON bodies.
function checkApiRequest(req) {
  const ct = String(req.headers["content-type"] || "");
  if (!ct.toLowerCase().startsWith("application/json")) return { status: 415, error: "Content-Type must be application/json" };
  const origin = req.headers.origin;
  if (origin) {
    let host;
    try { host = new URL(origin).host; } catch { return { status: 403, error: "Bad origin" }; }
    if (host !== req.headers.host) return { status: 403, error: "Cross-origin requests are not allowed" };
  }
  return null;
}

// ---------------- AI summary ----------------
const URGENT_TEXT =
  "URGENT: A red-flag signal was reported. Do not wait for an app — call 112 or take her to the nearest emergency facility now, then inform family.\n" +
  "तुरंत: गंभीर संकेत मिला है। ऐप का इंतज़ार न करें — अभी 112 पर फ़ोन करें या नज़दीकी अस्पताल ले जाएँ, फिर परिवार को बताएँ।";
const DISCLAIMER = "\n\n(AI-generated plain-language note. Not a diagnosis. A clinician must review abnormal readings.)";

async function aiSummary(body) {
  const v = body.vitals || {};
  const vitals = {
    bpSys: clampNum(v.bpSys, 40, 300), bpDia: clampNum(v.bpDia, 20, 200), sugar: clampNum(v.sugar, 10, 800)
  };
  const checkIn = String(body.checkIn || "").slice(0, 300);
  const missedNames = (Array.isArray(body.missedDoses) ? body.missedDoses : [])
    .slice(0, 10).map((n) => String(n).replace(/[^\w .\-()]/g, "").slice(0, 60) || "a scheduled medicine");
  const missedDoseCount = missedNames.length;

  // The transparent rule engine runs on the server too. The LLM may never downgrade it.
  const rule = SevaRisk.computeRisk({
    vitals, checkInText: checkIn, nowMinutes: 24 * 60 - 1, todayKey: "",
    medicines: missedNames.map((name, i) => ({ id: "x" + i, name, stockLeft: 99 }))
  });
  // Safety guard: emergencies get fixed, pre-reviewed wording — never generated text.
  if (rule.level === "URGENT") return { provider: "safety-rule", level: rule.level, summary: URGENT_TEXT };

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return {
      provider: "local-fallback", level: rule.level,
      summary: `Rule-based flag: ${rule.level}. ${rule.explanation}\nSuggested next steps: ${rule.actions.join(" ")}\n` +
        "(Gemini is not configured on this server; this text comes from the transparent local rules.)"
    };
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const generationConfig = { temperature: 0.2, maxOutputTokens: 450 };
  // 2.5-series models spend output tokens on "thinking"; disable it so the summary is not cut off.
  if (/2\.5/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };

  const payload = {
    systemInstruction: { parts: [{ text:
      "You write short care-coordination notes for the family of an elderly person in India. " +
      "Write 3-4 short sentences in simple English, then the same in simple Hindi (Devanagari). " +
      "Never diagnose, never name a disease, never suggest starting, stopping or changing any medicine or dose, " +
      "never claim the person is safe. You must not contradict or downgrade the rule-based flag you are given. " +
      "Say that abnormal readings or symptoms need clinician review." }] },
    contents: [{ role: "user", parts: [{ text:
      "Rule-based flag (authoritative): " + rule.level + " — " + rule.explanation +
      "\nDemo signals: " + JSON.stringify({ bpSystolic: vitals.bpSys, bpDiastolic: vitals.bpDia, glucose: vitals.sugar, missedDoseCount, checkIn })
    }] }],
    generationConfig
  };
  const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  });
  if (!resp.ok) throw Object.assign(new Error(`Gemini provider returned ${resp.status}`), { status: 502 });
  const data = await resp.json();
  const summary = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("\n").trim();
  if (!summary) throw Object.assign(new Error("Gemini returned no summary"), { status: 502 });
  return { provider: "gemini", model, level: rule.level, summary: summary.slice(0, 2000) + DISCLAIMER };
}

function clampNum(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

// ---------------- SMS (optional Twilio) ----------------
function smsConfigured() {
  const e = process.env;
  return !!(e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && e.TWILIO_FROM_NUMBER && e.SMS_ACCESS_PIN);
}

async function sendSms(body) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from, SMS_ACCESS_PIN: pin } = process.env;
  if (!smsConfigured()) return { sent: false, configured: false };
  if (body.consent !== true) throw Object.assign(new Error("Recipient consent is required"), { status: 400 });
  if (!safeEqual(body.accessPin || "", pin)) throw Object.assign(new Error("SMS access PIN is incorrect"), { status: 401 });
  const to = String(body.to || "");
  const message = String(body.message || "");
  if (!/^\+[1-9]\d{7,14}$/.test(to)) throw Object.assign(new Error("Recipient number must use E.164 format"), { status: 400 });
  if (message.length < 5 || message.length > 1400) throw Object.assign(new Error("Message must be 5–1400 characters"), { status: 400 });
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: from, Body: message }),
    signal: AbortSignal.timeout(15000)
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw Object.assign(new Error(`SMS provider rejected request (${resp.status})`), { status: 502 });
  return { sent: true, configured: true, provider: "Twilio", messageSid: data.sid || null, status: data.status || "accepted" };
}

// ---------------- HTTP ----------------
const FAMILIES = new Map(); // code -> { version, state, touched }; wiped after 24 h idle
setInterval(() => { const cut = Date.now() - 24 * 3600 * 1000; for (const [k, v] of FAMILIES) if (v.touched < cut) FAMILIES.delete(k); }, 30 * 60 * 1000).unref();

async function handle(req, res) {
  let url;
  try { url = new URL(req.url, "http://localhost"); } catch { return send(req, res, 400, { error: "Bad request" }); }
  const ip = req.socket.remoteAddress || "unknown";

  if (url.pathname === "/api/health" && (req.method === "GET" || req.method === "HEAD")) {
    return send(req, res, 200, {
      ok: true, service: "SevaSetu X v7 prototype backend",
      geminiConfigured: !!process.env.GEMINI_API_KEY, smsConfigured: smsConfigured(), familySync: true
    });
  }

  if (url.pathname === "/api/ai-summary") {
    if (req.method !== "POST") return send(req, res, 405, { error: "Method not allowed" });
    const bad = checkApiRequest(req);
    if (bad) return send(req, res, bad.status, { error: bad.error });
    if (!allow("ai:" + ip, 10, 10 * 60 * 1000)) return send(req, res, 429, { error: "AI summary rate limit reached. Wait a few minutes." });
    try { return send(req, res, 200, await aiSummary(await readJsonBody(req))); }
    catch (e) { return send(req, res, e.status || 502, { error: e.message || "AI service unavailable" }); }
  }

  if (url.pathname === "/api/send-sms") {
    if (req.method !== "POST") return send(req, res, 405, { error: "Method not allowed" });
    const bad = checkApiRequest(req);
    if (bad) return send(req, res, bad.status, { error: bad.error });
    if (!allow("sms:" + ip, 3, 10 * 60 * 1000)) return send(req, res, 429, { error: "SMS rate limit reached. Wait 10 minutes." });
    try {
      const result = await sendSms(await readJsonBody(req));
      if (!result.configured) return send(req, res, 503, { error: "SMS provider is not configured on this server." });
      return send(req, res, 200, result);
    } catch (e) { return send(req, res, e.status || 400, { error: e.message || "SMS could not be sent" }); }
  }

  // ---- Family live-sync (in-memory relay; fictional demo data only) ----
  if (url.pathname === "/api/family/push" || url.pathname === "/api/family/pull") {
    if (req.method !== "POST") return send(req, res, 405, { error: "Method not allowed" });
    const bad = checkApiRequest(req);
    if (bad) return send(req, res, bad.status, { error: bad.error });
    const isPush = url.pathname.endsWith("push");
    if (!allow((isPush ? "fpush:" : "fpull:") + ip, isPush ? 60 : 120, 60 * 1000)) return send(req, res, 429, { error: "Too many sync requests. Slow down." });
    try {
      const body = await readJsonBody(req);
      const code = String(body.code || "").toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) return send(req, res, 400, { error: "Family code must be 6 letters/digits." });
      const cur = FAMILIES.get(code);
      if (!isPush) return send(req, res, 200, cur ? { found: true, version: cur.version, state: cur.state } : { found: false });
      const version = Number(body.version);
      if (!Number.isFinite(version) || !body.state || typeof body.state !== "object") return send(req, res, 400, { error: "version and state required" });
      if (!cur && FAMILIES.size >= 500) return send(req, res, 503, { error: "Demo relay is full. Try again later." });
      if (!cur || version >= cur.version) FAMILIES.set(code, { version, state: body.state, touched: Date.now() });
      return send(req, res, 200, { ok: true, version: FAMILIES.get(code).version });
    } catch (e) { return send(req, res, e.status || 400, { error: e.message || "Sync failed" }); }
  }

  if (req.method !== "GET" && req.method !== "HEAD") return send(req, res, 405, { error: "Method not allowed" });

  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return send(req, res, 400, { error: "Bad request" }); }
  if (pathname === "/") pathname = "/index.html";
  if (!PUBLIC_FILES.has(pathname)) return send(req, res, 404, { error: "Not found" });

  fs.readFile(path.join(ROOT, pathname), (err, buf) => {
    if (err) return send(req, res, 404, { error: "Not found" });
    send(req, res, 200, buf, MIME[path.extname(pathname)] || "application/octet-stream", "no-cache");
  });
}

function createServer() {
  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error("Unhandled request error:", err.message);
      if (!res.headersSent) send(req, res, 500, { error: "Internal error" });
      else res.end();
    });
  });
}

if (require.main === module) {
  loadDotEnv();
  const PORT = Number(process.env.PORT || 8080);
  const HOST = process.env.HOST || "127.0.0.1"; // set HOST=0.0.0.0 to test from a phone on the same Wi-Fi
  createServer().listen(PORT, HOST, () => {
    console.log(`SevaSetu X v7 running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
    console.log(`Gemini: ${process.env.GEMINI_API_KEY ? "configured" : "not configured (local rules only)"} • SMS: ${smsConfigured() ? "configured" : "not configured"}`);
  });
}

module.exports = { createServer, aiSummary, PUBLIC_FILES };
