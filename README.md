# SevaSetu X — सेवा सेतु
**Live demo:** https://sevasetu-x.onrender.com *(free server — first load may take ~50 seconds)*

**Live video link:** https://youtu.be/jXYIcAHG99A

**A care bridge for elders living alone: the elder, migrant children, the local ASHA/neighbour and the PHC doctor work from one shared, explainable picture.**

Innovate India National Hackathon 2026 (DevHarbour) — Round 2 working prototype · v7

---

## The problem
Millions of Indian elders live alone while their children work in other cities. They manage several daily medicines (BP, sugar, cholesterol), often cannot read English, and the people who care about them — family far away and a neighbour or ASHA nearby — have no shared view of how the day is going. A reminder app on its own does not close the loop: **who notices a missed dose, and who acts on it?**

## What SevaSetu X does
| For | What they get |
|---|---|
| **Elder (Amma)** | Hindi-first screen, big tap targets, 6 one-tap voice check-ins in Devanagari, Hindi speech output, one-tap "✓ दवा ली" dose confirmation, a big **🆘 मदद / HELP** button with one-tap **112**, **Elderline 14567** and family calling. |
| **Family (far away)** | A live care flag (LOW / WATCH / HIGH / URGENT) with a **"Why this flag?" points table** and suggested next steps, a 7-day BP trend, overdue doses, refill forecast, an alert they can share on WhatsApp, SMS or email in one tap, and a circle-of-care log. |
| **ASHA / neighbour** | Stock with **days-left forecast**, Jan Aushadhi generic reminder, emergency contact set-up. |
| **PHC doctor** | A one-page **pre-visit brief**: adherence, 7-day systolic average/range, symptoms, and auto-generated questions. Copy, or print to PDF. |

## Why it's different
1. **Explainable, not a black box.** Every point in the score is a named rule shown on screen. Families and doctors can see *why*.
2. **Rules stay in charge of AI.** The optional Gemini summary receives the rule flag and is told never to downgrade it. For red-flag cases the server **skips the AI entirely** and returns fixed, pre-reviewed emergency wording.
3. **Red flags override the score.** Chest pain, breathlessness, a fall, fainting, stroke signs, BP ≥180/120 or sugar <54 → **URGENT** and a 112 call button, even if the vitals otherwise look fine.
4. **Built for real Indian speech.** `hi-IN` speech recognition returns Devanagari (मुझे चक्कर आ रहा है), so the symptom detector understands Devanagari, Hinglish and English. It reads Hindi negation by clause: "सीने में दर्द नहीं है" and "मैं नहीं गिरी" are **not** flagged, while "साँस नहीं आ रही", "बोल नहीं पा रही" and "चेहरा टेढ़ा हो गया" **are** (the "नहीं" there means the symptom). "dard nahi ruk raha" still counts as pain.
5. **Time-aware doses.** A dose only counts as missed 60 minutes after its time, not just because it is still pending.
6. **Honest by design.** The pill photo is preview-only ("NOT VERIFIED"). Nothing is sent automatically. Data is fictional. Each device keeps its own copy; linked devices sync through the small Node relay (in-memory, wiped after 24 h idle).

## Run it (2 minutes)
Requirements: **Node.js 20+**. No `npm install` needed — zero dependencies.

```bash
cd SevaSetu-X-v7
npm start          # → http://localhost:8080
npm test           # 27 automated tests (rule engine, Hindi negation, family sync, server security)
```
Testing on a phone on the same Wi-Fi: `HOST=0.0.0.0 npm start` (PowerShell: `$env:HOST="0.0.0.0"; npm start`), then open `http://<your-PC-IP>:8080`. Mic and location need `localhost` or HTTPS.

Opening `index.html` directly also works (offline mode) — only the AI summary and server SMS need the server.

### Optional integrations (only with your own accounts)
1. Copy `.env.example` to `.env`.
2. `GEMINI_API_KEY` → plain-language summaries (`GEMINI_MODEL` defaults to `gemini-2.5-flash`; change it if Google renames models).
3. Twilio SID, token, sender number and a private `SMS_ACCESS_PIN` → server-side SMS.
4. Restart `npm start`. Never commit `.env` (it is in `.gitignore`).

## Demo in 3 minutes
See **DEMO_SCRIPT.md**. Scenario buttons A–D set a *demo clock*, so the dose logic gives the same result at any time of day. Press "Use live time" to return to real time.

## Files
| File | Purpose |
|---|---|
| `index.html`, `styles.css` | UI: 3 role views, accessible tabs, modals with focus trap and Esc |
| `app.js` | Browser state, rendering, voice, SOS, sharing, doctor brief |
| `risk-engine.js` | **Shared** transparent rule engine (runs in browser *and* server) |
| `server.js` | Static server (allow-list), Gemini proxy with safety guard, optional Twilio SMS |
| `tests/` | `node:test` suites — `npm test` |
| `ARCHITECTURE.md` · `DEMO_SCRIPT.md` · `TEST_CHECKLIST.md` · `CHANGELOG.md` | Design, pitch, QA, v5→v6 fixes |

## Family live-sync (what is real, what is not)
- **Real:** two phones/browsers that open the app from the same running server and enter the same 6-character family code stay in sync (elder taps a dose → family screen updates within ~4 s). Test it with two browser windows.
- **Not real yet:** no user accounts or login, no permanent database (the relay is in-memory), and the code is the only secret. Use fictional data only. A production version would add OTP login + an encrypted database.
- Opened as a plain file (no server) the link is demo-only on that device, and the app says so.

## Risk-score baseline
No assumptions: "lives alone" (+10) comes from the profile checkbox, and +5 applies only if 5+ daily medicines are actually listed.

## Honest limitations
- Fictional sample data. Do not enter real patient information.
- The rule thresholds are illustrative and **not clinically validated**. The flag is a prompt for human follow-up, never a diagnosis or a treatment decision.
- No pill recognition, no automatic emergency dispatch, no wearable/EHR integration, multi-device sync is only a demo relay (in-memory, no accounts), no real authentication.
- Production would need: accounts and role-based access, encrypted cloud store with consent and retention, clinical governance and threshold validation, pharmacist-reviewed medicine data, delivery receipts, accessibility testing with elders, and a security review.

## Roadmap (not built — next steps)
Pilot with consent alongside ASHA workers → measure dose-confirmation rate, time from flag to human follow-up, and false-alert rate · ABHA-linked records · Bluetooth BP-monitor import · more Indian languages · IVR voice calls for elders without smartphones.

## Emergency
This software is **not an emergency service**. In India call **112**. Senior-citizen helpline: **14567**.
