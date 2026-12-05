# v7 (final polish)
- Hindi/Hinglish symptom detection rewritten: clause-level negation, Devanagari normalisation, "cannot breathe/speak" phrases, stroke signs (face droop, slurred speech, arm weakness), vomiting. 12 new tests.
- Real cross-device Family sync (6-char code, Node relay) + tests. UI no longer calls this a login.
- Risk baseline now comes from the profile (lives alone) instead of a hard-coded +10.
- UI: removed the check-mark glyph that rendered as an empty "[ ]" box on some fonts; patient name is now one consistent name; "Demo controls" label.

# Changelog — v5 → v6 (Round 2 hardening)

## Security fixes
- **Critical:** v5 served every file in the folder, so `GET /.env` exposed the Gemini key, Twilio credentials and SMS PIN. v6 serves only an allow-list of 5 public files.
- **Crash:** a malformed URL (`/%E0`) threw an unhandled error inside the async handler, which stops Node 20+. Now it returns 400.
- XSS: the appointment text was inserted into the doctor brief without escaping. Now everything is escaped.
- CSRF: APIs now require a JSON content type and a same-origin `Origin`.
- Timing-safe PIN comparison, a rate limit on AI calls (only SMS had one), body limit 2 MB → 16 KB, binds to `127.0.0.1` by default, extra security headers.

## Safety fixes
- `hi-IN` speech recognition returns Devanagari, so v5's romanised keywords never matched mic input. Devanagari symptom lexicon added.
- "Saans phool rahi hai" (breathlessness) got "Bahut achha Amma!" and +10 points in v5. Now it is a red flag → URGENT.
- Chest pain with normal vitals was only WATCH in v5. Red flags now force URGENT, with a one-tap 112 button.
- New: low sugar (<70, <54), very high BP (≥180/120), low BP (<90).
- Pending doses that weren't due yet counted as "missed". Now a dose is overdue only 60 min after its time; the demo clock keeps scenarios repeatable.
- The AI summary can no longer contradict the rule flag; red flags skip the LLM and return fixed wording.
- Gemini 2.5 "thinking" used up the 220-token budget, so summaries could come back empty or cut off. Thinking is disabled and the budget raised; the model is configurable.

## Bug fixes
- Big-text mode barely worked: sizes are in `rem`, but v5 changed the `body` font size. Fixed on the root element, and the setting is remembered.
- Undo did not restore stock.
- Audit messages were escaped twice (`&amp;` shown).
- Scenario C promised "Wrong pill" but didn't show it; it is now labelled correctly.
- Hindi speech read romanised text with English pronunciation. Replies now carry Devanagari for speech plus a romanised line.
- Jan Aushadhi prices per strip (₹12, ₹18, ₹15) were invented. Replaced with the official "typically 50–80% cheaper" range.
- localStorage from older versions could break the app; there is now a schema check.

## New features
- "Why this flag?" points table + suggested next steps
- URGENT level, one-tap 112 / Elderline 14567 / family calling, a big elder HELP button
- WhatsApp / SMS-app / email sharing (works without Twilio)
- Days-left refill forecast; per-member circle-of-care logging; emergency contact
- Doctor brief with 7-day stats and auto-generated questions; prints only the brief
- Accessible tabs (ARIA, arrow keys), modal focus trap + Esc, skip link, focus outlines, reduced motion
- Shared rule engine + 19 automated tests (`npm test`)
