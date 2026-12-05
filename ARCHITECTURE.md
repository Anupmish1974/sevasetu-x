# SevaSetu X v7 — Architecture

```text
 Elder (Hindi, voice, big buttons)   Family (remote)   ASHA / neighbour   PHC doctor
                 \                        |                  |               /
                  +----------- Responsive browser UI (index.html + app.js) --+
                                          |
                         risk-engine.js  (pure, shared, unit-tested)
                   symptoms (Devanagari / Hinglish / English, negation)
                   time-aware doses · BP · sugar · stock · freshness
                   → score + named factors + red flags + next steps
                                          |
                     localStorage (per device, schema v7)  +  in-memory family relay (server.js, demo only)
                                          |
                     Same-origin Node.js server (zero dependencies)
             +----------------------------+-----------------------------+
             |                            |                             |
   Static allow-list            /api/ai-summary                 /api/send-sms
   (never .env / source)  rule engine re-run on server      consent + E.164 +
                          URGENT → fixed text, no LLM       operator PIN (timing-safe)
                          else Gemini, told not to          + rate limit (3 / 10 min)
                          downgrade the rule flag            → Twilio (optional)
```

## Rule engine (risk-engine.js)
| Signal | Points |
|---|---|
| Baseline (elder alone, 3 daily medicines) | +10 |
| Each dose not confirmed 60 min after its time | +15 |
| BP ≥140/90 · ≥160/100 · **≥180/120 (red flag)** | +12 · +25 · +40 |
| Systolic <90 (fall risk) | +25 |
| Sugar ≥180 · ≥300 · <70 · **<54 (red flag)** | +15 · +30 · +30 · +40 |
| Minor symptom (dizziness, fatigue, headache, sweating, pain), max 2 | +15 each |
| **Red-flag symptom** (chest pain, breathlessness, fall, fainting, stroke signs) | +40 |
| Stock ≤2 days (max 2) · vitals older than 24 h | +5 · +5 |

Levels: <35 LOW · 35–69 WATCH · ≥70 HIGH · **any red flag → URGENT** (overrides the score). Thresholds follow commonly published BP/glucose bands but are **illustrative and unvalidated**.

## Trust and data boundaries
- `localStorage` is the local store on each device. Linked devices share state through an in-memory relay in `server.js` (`/api/family/push` and `/pull`, 6-character code, 24 h wipe). It has no login and no database, so it is demo-only with fictional data.
- API keys are read only by `server.js` from the environment / `.env` and are never sent to the browser. The server serves only 5 allow-listed files.
- POST APIs require `Content-Type: application/json` and a same-origin `Origin` (blocks CSRF from other sites); body limit 16 KB; per-IP rate limits.
- The AI request contains only sample vitals, missed-dose names and the check-in text. The server stores nothing.
- Location is read once, only after the user taps "Attach my location", and only goes into that one message.
- The pill photo stays in the browser; no vision service is called.
- Security headers: strict CSP (`script-src 'self'`), `X-Frame-Options: DENY`, `nosniff`, `no-referrer`, a Permissions-Policy.
- Default bind address `127.0.0.1`; LAN only if `HOST=0.0.0.0` is set on purpose.

## Production work still required
Authenticated accounts with role-based access (elder / family / ASHA / clinician), an encrypted backed-up database with consent, retention and deletion, ABDM/ABHA alignment, clinical governance and validation of thresholds, pharmacist-reviewed medicine catalogue, delivery webhooks and escalation if an alert is not acknowledged, accessibility testing with elders, multilingual QA, abuse prevention, monitoring, and a legal/privacy (DPDP Act) review.
