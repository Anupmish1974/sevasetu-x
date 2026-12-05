"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../risk-engine.js");

const TODAY = "2026-12-03";
const meds = (taken) => [
  { id: "m1", name: "Amlodipine 5mg", time: "08:00", dosesPerDay: 1, stockLeft: 10, takenOn: taken[0] ? TODAY : null },
  { id: "m2", name: "Metformin 500mg", time: "13:30", dosesPerDay: 1, stockLeft: 10, takenOn: taken[1] ? TODAY : null },
  { id: "m3", name: "Atorvastatin 10mg", time: "21:00", dosesPerDay: 1, stockLeft: 10, takenOn: taken[2] ? TODAY : null }
];
const run = (o) => R.computeRisk({ todayKey: TODAY, nowMs: Date.now(), ...o });
const ids = (phrase) => R.detectSymptoms(phrase).map((s) => s.id);

test("Scenario A — safe day is LOW", () => {
  const r = run({ vitals: { bpSys: 124, bpDia: 80, sugar: 108 }, medicines: meds([1, 1, 0]), checkInText: "Sab badhiya hai, walk ho gayi", nowMinutes: 17 * 60 });
  assert.equal(r.level, "LOW");
});

test("Scenario B — missed dose + fatigue + elevated BP is WATCH", () => {
  const r = run({ vitals: { bpSys: 146, bpDia: 91, sugar: 138 }, medicines: meds([1, 0, 0]), checkInText: "Aaj thoda thakan lag rahi hai", nowMinutes: 15 * 60 });
  assert.equal(r.level, "WATCH");
  assert.deepEqual(r.overdue, ["Metformin 500mg"]);
});

test("Scenario C — dizziness + high BP + 2 missed is HIGH", () => {
  const r = run({ vitals: { bpSys: 164, bpDia: 98, sugar: 192 }, medicines: meds([0, 0, 0]), checkInText: "Mujhe chakkar aa raha hai", nowMinutes: 15 * 60 });
  assert.equal(r.level, "HIGH");
});

test("Red flag overrides the score: chest pain with normal vitals is URGENT", () => {
  const r = run({ vitals: { bpSys: 122, bpDia: 78, sugar: 100 }, medicines: meds([1, 1, 1]), checkInText: "Seene mein dard ho raha hai", nowMinutes: 22 * 60 });
  assert.equal(r.level, "URGENT");
  assert.match(r.actions[0], /112/);
});

test("Doses not yet due are NOT counted as missed", () => {
  const r = run({ vitals: { bpSys: 120, bpDia: 80, sugar: 100 }, medicines: meds([0, 0, 0]), checkInText: "", nowMinutes: 8 * 60 + 30 });
  assert.equal(r.overdue.length, 0);
  assert.equal(R.doseStatus(meds([0, 0, 0])[0], 8 * 60 + 30, TODAY), "due");
});

test("BP ≥180/120 is a red flag; low sugar <70 raises a flag; <54 is a red flag", () => {
  assert.equal(run({ vitals: { bpSys: 186, bpDia: 100, sugar: 110 }, medicines: [], nowMinutes: 600 }).level, "URGENT");
  const low = run({ vitals: { bpSys: 120, bpDia: 80, sugar: 62 }, medicines: [], nowMinutes: 600 });
  assert.equal(low.level, "WATCH");
  assert.ok(low.actions.some((a) => /low-sugar/i.test(a)));
  assert.equal(run({ vitals: { bpSys: 120, bpDia: 80, sugar: 48 }, medicines: [], nowMinutes: 600 }).level, "URGENT");
});

test("Devanagari speech transcripts are understood (hi-IN mic output)", () => {
  assert.deepEqual(ids("मुझे चक्कर आ रहा है"), ["dizzy"]);
  assert.deepEqual(ids("सीने में दर्द हो रहा है"), ["chest"]);
  assert.deepEqual(ids("साँस फूल रही है"), ["breath"]);
  assert.deepEqual(ids("मैं गिर गई"), ["fall"]);
});

test("Hinglish red flags that v5 answered with 'Bahut achha!'", () => {
  assert.ok(R.detectSymptoms("saans phool rahi hai").some((s) => s.redFlag));
  assert.ok(R.detectSymptoms("main gir gayi").some((s) => s.redFlag));
});

test("Negation handled, but only in explicit forms", () => {
  assert.deepEqual(ids("chakkar nahi aa raha"), []);
  assert.deepEqual(ids("dard nahi hai"), []);
  assert.deepEqual(ids("no pain today"), []);
  assert.deepEqual(ids("चक्कर नहीं आ रहा"), []);
  // "pain is not stopping" must still count as pain
  assert.deepEqual(ids("dard nahi ruk raha"), ["pain"]);
});

test("No false positives from substrings", () => {
  assert.deepEqual(ids("Going to Spain next week"), []);
  assert.deepEqual(ids("Maine subah ki dawai le li hai"), []);
});

test("Every score point is explained", () => {
  const r = run({ vitals: { bpSys: 164, bpDia: 98, sugar: 192 }, medicines: meds([0, 0, 0]), checkInText: "Mujhe chakkar aa raha hai", nowMinutes: 15 * 60 });
  const sum = r.factors.reduce((a, f) => a + f.points, 0);
  assert.equal(r.score, Math.min(99, sum));
  assert.ok(r.factors.every((f) => typeof f.label === "string" && f.points > 0));
});

test("Low stock forecast", () => {
  assert.equal(R.stockDays({ stockLeft: 5, dosesPerDay: 2 }), 2);
  const r = run({ vitals: { bpSys: 120, bpDia: 80, sugar: 100 }, medicines: [{ id: "a", name: "X", time: "08:00", stockLeft: 1, takenOn: TODAY }], nowMinutes: 600 });
  assert.ok(r.actions.some((a) => /Refill/.test(a)));
});

// ---- v7: Hindi / Hinglish negation and "cannot ..." phrasing ----
test("Hindi denial sentences do NOT raise a red flag", () => {
  for (const p of ["सीने में दर्द नहीं है", "सीने में दर्द नहीं हो रहा", "मैं नहीं गिरी", "मैं गिरी नहीं", "सांस लेने में तकलीफ नहीं है",
                   "मुँह टेढ़ा नहीं हुआ", "सांस ठीक है", "seene mein dard nahi hai", "chakkar nahi aa raha", "no chest pain"]) {
    assert.deepEqual(ids(p), [], p);
  }
});

test("Hindi 'cannot do' sentences ARE red flags (the negative word means the symptom)", () => {
  assert.deepEqual(ids("साँस नहीं आ रही"), ["breath"]);
  assert.deepEqual(ids("saans nahi aa rahi"), ["breath"]);
  assert.deepEqual(ids("बोल नहीं पा रही"), ["stroke"]);
  assert.deepEqual(ids("हाथ उठा नहीं पा रही"), ["stroke"]);
  assert.deepEqual(ids("होश नहीं है"), ["faint"]);
});

test("Stroke signs in Hindi / Hinglish are detected", () => {
  for (const p of ["चेहरा टेढ़ा हो गया", "बोलने में दिक्कत हो रही है", "जुबान लड़खड़ा रही है", "chehra tedha ho gaya", "bolne mein dikkat"]) {
    assert.deepEqual(ids(p), ["stroke"], p);
  }
  assert.equal(run({ vitals: { bpSys: 120, bpDia: 80, sugar: 100 }, medicines: [], checkInText: "चेहरा टेढ़ा हो गया", nowMinutes: 600 }).level, "URGENT");
});

test("Mixed sentences: denial of one symptom never hides another", () => {
  assert.deepEqual(ids("मैं गिरी नहीं लेकिन सीने में दर्द है"), ["chest"]);
  assert.deepEqual(ids("सीने में दर्द नहीं है, चक्कर आ रहा है"), ["dizzy"]);
  assert.deepEqual(ids("सीने में दर्द और चक्कर नहीं है"), ["chest"]); // ambiguous → stay safe
  assert.deepEqual(ids("dard nahi ruk raha"), ["pain"]);
});

test("Baseline points come from the profile, never assumed", () => {
  const base = { vitals: { bpSys: 120, bpDia: 80, sugar: 100 }, medicines: meds([1, 1, 1]), nowMinutes: 22 * 60 };
  assert.equal(run(base).factors.length, 0);
  const alone = run({ ...base, profile: { livesAlone: true } });
  assert.ok(alone.factors.some((f) => /Lives alone/.test(f.label)));
});

test("Arm / leg weakness (stroke sign) is detected in English, Hindi and Hinglish", () => {
  for (const p of ["Left arm weakness", "right arm numb", "हाथ नहीं उठ रहा", "मेरा हाथ ठीक से काम नहीं कर रहा", "हाथ में कमजोरी", "haath nahi utth raha", "haath kaam nahi kar raha", "पैर काम नहीं कर रहा"]) {
    assert.ok(ids(p).includes("stroke"), p);
  }
  for (const p of ["हाथ ठीक है", "arm is fine", "हाथ में कमजोरी नहीं है"]) assert.ok(!ids(p).includes("stroke"), p);
  assert.equal(run({ vitals: { bpSys: 120, bpDia: 80, sugar: 100 }, medicines: [], checkInText: "Left arm weakness", nowMinutes: 600 }).level, "URGENT");
});
