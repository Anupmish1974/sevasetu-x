# SevaSetu X v7 — pre-submission checklist

## Automated (`npm test`, 19 tests)
- [ ] Scenarios A/B/C/D give LOW / WATCH / HIGH / URGENT
- [ ] Red flags override the score; BP ≥180/120 and sugar <54 are red flags; sugar <70 is flagged
- [ ] Doses not yet due are not counted as missed
- [ ] Devanagari + Hinglish symptoms detected; explicit negation handled; no "Spain → pain" false positive
- [ ] Server never serves `.env`, `server.js`, `package.json` or traversal paths
- [ ] Malformed URL → 400, server keeps running
- [ ] APIs reject non-JSON and cross-origin requests
- [ ] AI falls back to local rules without a key; red flags bypass the AI
- [ ] SMS reports not-configured; oversized bodies → 413

## Manual (Chrome, desktop + Android phone)
- [ ] `npm start` → `http://localhost:8080`; badge shows "Backend ✓"
- [ ] Tabs work by click and by ←/→ keys
- [ ] Big-text toggle visibly enlarges everything and is remembered after refresh
- [ ] Dose confirm lowers stock; Undo restores it
- [ ] Vitals form rejects diastolic ≥ systolic and out-of-range values
- [ ] Mic (hi-IN) → say "मुझे चक्कर आ रहा है" → WATCH/HIGH reply in Hindi
- [ ] Chest-pain chip → URGENT, SOS opens, Esc / "I am safe" cancels
- [ ] Alert modal: WhatsApp, SMS app and Email links open with the message; Copy works
- [ ] Save an emergency contact → "Call family" buttons appear in SOS
- [ ] Photo upload always says NOT VERIFIED
- [ ] Print / save PDF prints only the doctor brief
- [ ] Reset demo restores sample data
- [ ] No console errors

## Submission
- [ ] Record the screen video from this exact build (follow DEMO_SCRIPT.md)
- [ ] Screenshots: Elder view, "Why this flag?" open, SOS screen, doctor brief
- [ ] Push to GitHub **without** `.env` (check `.gitignore`)
- [ ] Do not describe roadmap items as built
