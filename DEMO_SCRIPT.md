# SevaSetu X v7 — 3-minute judge demo

**Before you start:** `npm start`, open `http://localhost:8080`, press **Reset demo**. Turn the volume up (Hindi speech). Keep the browser at about 90% zoom.

**0:00 Hook (20 s)**
"Savita Devi is 72 and lives alone. Her son is in Pune, her daughter in Bhopal. Three medicines a day. When she misses one, or feels dizzy, *who notices — and who acts?* SevaSetu X is the bridge: one explainable picture for the elder, the family, the ASHA worker and the doctor."

**0:20 Elder view (35 s)**
Point to the Hindi greeting and the big buttons. Tap **😴 थकान लग रही है** → Seva Didi replies and **speaks in Hindi**. Tap **✓ दवा ली** on a dose → stock drops, the audit log updates. "No reading English, no typing."

**0:55 Scenario B → Family view (35 s)**
Click **B**. Open **Why this flag?** "Every point is a named rule — missed Metformin +15, BP 146/91 +12, fatigue +15 = WATCH. No black box. And it suggests the human next step — call Amma, re-check BP, and *never double a missed dose*." Switch to the **Family** tab: overdue dose, refill in 4 days, 7-day trend.

**1:30 Scenario D — red flag (35 s)**
Click **D** (chest pain). "A red flag overrides the score — this is URGENT even though the vitals look moderate." The SOS screen shows **112, Elderline 14567, call family**. Tap **Prepare alert now** → "one tap to WhatsApp, SMS or email, optional location. We never pretend something was sent automatically."

**2:05 AI that can't overrule safety (20 s)**
Family tab → **Generate summary**. "Gemini is optional and server-side. The rule flag goes with it and can't be downgraded. For red flags the server doesn't call the AI at all — it returns fixed emergency wording."

**2:25 Doctor brief + schemes (20 s)**
ASHA/Doctor tab → the brief: adherence, 7-day average, auto-generated questions → **Print / save PDF**. Point to Jan Aushadhi refill and Ayushman Vay Vandana.

**2:45 Close (15 s)**
"19 automated tests, zero dependencies, runs offline. Next: a consent-based pilot with ASHA workers, measuring dose confirmation, time to human follow-up and false-alert rate before any clinical use."

## Judge Q&A — honest answers
- **Is it medical AI / a diagnosis?** No. Transparent rules prompt a human; thresholds are illustrative and unvalidated.
- **Does it identify pills?** No. The photo is preview-only and always says NOT VERIFIED; the match/mismatch buttons are labelled simulations.
- **Does SOS call an ambulance?** No. It shows one-tap 112 / 14567 / family calling and prepares a message a person sends.
- **What if the mic hears Devanagari?** Handled — the detector understands Devanagari, Hinglish and English, with a unit test for each.
- **Is data synced across phones?** Yes, as a demo: enter the same 6-character family code on two phones and they sync through the server relay (in-memory, 24 h). It is not secure: no login, the code is the only key, so only fictional data is used. Production next step: OTP login, consent and an encrypted database.
- **Is the API key safe?** Yes. It stays on the server; the server only serves 5 allow-listed files (tested — `/.env` returns 404).
