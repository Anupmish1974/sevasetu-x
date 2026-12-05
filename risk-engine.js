/*
 * SevaSetu X — transparent rule engine (shared by browser and server).
 * Pure functions, no DOM, no network. Every point added to the score is
 * returned as a named factor so families, ASHA workers and judges can see
 * exactly WHY a flag was raised. Illustrative only — NOT clinically validated.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SevaRisk = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DOSE_GRACE_MIN = 60;   // a dose counts as "overdue" 60 min after its time
  const DUE_WINDOW_MIN = 30;   // shown as "due now" from 30 min before
  const LOW_STOCK_DAYS = 2;

  // Symptom lexicon: Hinglish (romanised), English and Devanagari.
  // Browser speech recognition with lang=hi-IN returns Devanagari, so both are required.
  // `latin` / `dev` = words that mean the symptom IS present unless negated in the same clause.
  // `always` = whole phrases that mean the symptom is present EVEN THOUGH they contain "नहीं"
  //            (e.g. "साँस नहीं आ रही" = cannot breathe, "बोल नहीं पा रही" = cannot speak).
  const SYMPTOMS = [
    { id: "chest", label: "chest pain / pressure", redFlag: true,
      latin: ["chest", "seene", "seena", "sine mein", "sine me", "chhati", "chhaati", "chhaati", "dil mein dard", "dil me dard", "heart pain"],
      dev: ["सीने", "सीना", "छाती", "दिल में दर्द", "दिल मे दर्द", "सीने में जकड़न"], always: [] },
    { id: "breath", label: "breathlessness", redFlag: true,
      latin: ["saans", "saas phool", "saans phool", "dam phool", "dam ghut", "breath", "breathless", "breathing"],
      dev: ["सांस", "साँस", "दम फूल", "दम घुट", "हांफ", "हाँफ"],
      always: ["(?:सांस|saans|saas)[^,।.]{0,14}(?:नहीं|नही|nahi|nahin|nhi)\\s*(?:आ|ले|पा|चल|ठहर|aa|le|pa|chal)",
               "(?:सांस|saans|saas)\\s*(?:लेने|lene)[^,।.]{0,6}(?:तकलीफ|दिक्कत|परेशानी|takleef|dikkat|pareshani)(?!\\s*(?:नहीं|नही|nahi|nahin|nhi))"] },
    { id: "faint", label: "fainting / unresponsive", redFlag: true,
      latin: ["behosh", "behoshi", "faint", "fainted", "unconscious", "passed out", "hosh nahi"], dev: ["बेहोश", "होश नहीं"],
      always: ["होश\\s*(?:नहीं|नही)\\s*(?:है|रहा|रही)", "hosh\\s*(?:nahi|nahin|nhi)\\s*(?:hai|he|raha|rahi)"] },
    { id: "fall", label: "fall (possible injury)", redFlag: true,
      latin: ["gir gayi", "gir gaya", "gir gai", "gir padi", "gir pada", "girgayi", "giri", "girna", "fell", "fall", "fallen"],
      dev: ["गिर"], always: [] },
    { id: "stroke", label: "face/arm weakness or speech difficulty", redFlag: true,
      latin: ["lakwa", "lakva", "paralysis", "numb", "slurred", "muh tedha", "munh tedha", "chehra tedha", "chehra tedhi", "mooh tedha",
              "face droop", "ladkhada", "zubaan", "jubaan", "bolne mein dikkat", "bolne me dikkat", "bolne mein takleef", "bolne me takleef"],
      combo: ["(?:arm|hand|leg|face|haath|hath|baanh|baju|pair|paon|taang|हाथ|बांह|बाजू|पैर|पांव|टांग)[^,।.]{0,18}(?:weak|weakness|numb|droop|kamzor|kamjor|sunn|कमजोर|कमजोरी|सुन्न|लटक)",
               "(?:weak|weakness|numbness|numb|kamzori|कमजोरी)[^,।.]{0,18}(?:arm|hand|leg|face|haath|baanh|pair|हाथ|बांह|पैर|टांग)"],
      dev: ["लकवा", "सुन्न", "मुंह टेढ़ा", "मुँह टेढ़ा", "मुह टेढ़ा", "चेहरा टेढ़ा", "चेहरा लटक", "चेहरा एक तरफ", "लड़खड़ा", "जुबान", "ज़ुबान", "जबान",
            "बोलने में दिक्कत", "बोलने में तकलीफ", "बोलने मे दिक्कत", "बोलने में परेशानी", "आवाज़ अटक", "आवाज अटक"],
      always: ["(?:बोल|बात)[^\\s,।.]*\\s*(?:कर\\s*)?(?:नहीं|नही)\\s*(?:पा|सक)", "(?:bol|baat)[^\\s,।.]*\\s*(?:nahi|nahin|nhi)\\s*(?:pa|sak)",
               "(?:हाथ|बांह|बाजू|पैर|पांव|टांग|haath|hath|baanh|baju|pair|paon|taang)[^,।.]{0,15}?(?:उठ|हिल|काम|uth|utth|hil|kaam)[^\\s,।.]*\\s*(?:नहीं|नही|nahi|nahin|nhi)",
               "(?:हाथ|बांह|बाजू|पैर|पांव|टांग|haath|hath|baanh|baju|pair|paon|taang)[^,।.]{0,15}?(?:नहीं|नही|nahi|nahin|nhi)\\s*(?:उठ|हिल|काम|uth|utth|hil|kaam)"] },
    { id: "dizzy", label: "dizziness",
      latin: ["chakkar", "dizzy", "dizziness", "giddy", "vertigo", "andhera", "andheri"], dev: ["चक्कर", "अंधेरा", "अँधेरा"], always: [] },
    { id: "headache", label: "headache",
      latin: ["sir dard", "sar dard", "sir mein dard", "sir me dard", "headache"], dev: ["सिर दर्द", "सर दर्द", "सिर में दर्द", "सर में दर्द", "सिर मे दर्द"], always: [] },
    { id: "sweaty", label: "sweating / shakiness",
      latin: ["paseena", "pasina", "ghabrahat", "ghabra", "shaky", "shaking", "sweating", "kaanp"],
      dev: ["पसीना", "घबराहट", "घबरा", "काँप", "कांप"], always: [] },
    { id: "vomit", label: "vomiting / nausea",
      latin: ["ulti", "vomit", "nausea", "ji michla", "jee michla"], dev: ["उल्टी", "जी मिचल", "मितली"], always: [] },
    { id: "fatigue", label: "fatigue / weakness",
      latin: ["thakan", "thakaan", "thaki", "thaka", "tired", "weak", "weakness", "kamzori", "kamjori"],
      dev: ["थकान", "थकी", "थका", "कमजोरी", "कमज़ोरी"], always: [] },
    { id: "pain", label: "pain", latin: ["dard", "pain", "ache"], dev: ["दर्द"], always: [] }
  ];

  // ---- Devanagari-aware normalisation (nukta, chandrabindu, zero-width) ----
  function norm(str) {
    return String(str || "").toLowerCase().normalize("NFD")
      .replace(/\u093c/g, "")            // nukta: ढ़ → ढ, ज़ → ज
      .replace(/\u0901/g, "\u0902")      // chandrabindu → anusvara: साँस → सांस
      .replace(/[\u200b-\u200d\ufeff]/g, "")
      .normalize("NFC").replace(/\s+/g, " ").trim();
  }
  function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  const NEG_TOKEN = /(?:^|[^a-z])(?:nahi|nahin|nhi|nahee|not|no|without|never|bina)(?![a-z])|नहीं|नही|नहि|बिना/g;
  // "nahi ruk raha" = still hurting; "kam nahi hua" = not reduced; "theek nahi" = not well → NOT a denial.
  const CONTINUE_AFTER = /^\s*(?:ruk|rukk|ja\b|jaa|kam|ghat|theek|thik|ठीक|रुक|जा\b|जा रह|कम|घट)/;
  const CONTINUE_BEFORE = /(?:kam|ठीक|theek|thik|कम)\s*$/;
  const CONJ = /(?:^|\s)(?:aur|ya|and|or)(?=\s|$)|(?:^|\s)(?:और|या|तथा)(?=\s|$)/;
  const OK_AFTER = /^\s*(?:[^\s]{0,12}\s)?(?:ठीक|सामान्य|नॉर्मल|अच्छ[ाी]|theek|thik|normal|sahi|badhiya)\s*(?:है|हो गय[ाी]|ho gay[ai]|hai|he|chal)/;

  function findTerm(text, term, isDev) {
    const t = norm(term);
    if (isDev) {
      const idx = text.indexOf(t);
      return idx === -1 ? null : { index: idx, length: t.length };
    }
    // Word-start boundary: "pain" must not match "spain"; "fall" may match "falls".
    const re = new RegExp("(^|[^a-z])(" + escapeRegex(t) + ")", "i");
    const m = re.exec(text);
    return m ? { index: m.index + m[1].length, length: t.length } : null;
  }

  function isNegated(clause, hit, redFlag) {
    const end = hit.index + hit.length;
    NEG_TOKEN.lastIndex = 0;
    let m;
    while ((m = NEG_TOKEN.exec(clause))) {
      const negStart = m.index + (m[0].match(/^[^a-zनबह]/) ? 1 : 0);
      const negEnd = m.index + m[0].length;
      const after = clause.slice(negEnd, negEnd + 14);
      const before = clause.slice(Math.max(0, negStart - 8), negStart);
      if (CONTINUE_AFTER.test(after) || CONTINUE_BEFORE.test(before)) continue;
      // For red flags a conjunction between symptom and "nahi" means the "nahi" belongs to
      // another symptom ("seene mein dard aur chakkar nahi") — stay safe, do not negate.
      const between = negStart >= end ? clause.slice(end, negStart) : clause.slice(negEnd, hit.index);
      if (redFlag && CONJ.test(" " + between + " ")) continue;
      return true;
    }
    // "dard theek hai / saans normal hai" → no symptom
    return OK_AFTER.test(clause.slice(end, end + 30));
  }

  const ALWAYS_CACHE = new Map();
  function alwaysRegexes(s) {
    if (!ALWAYS_CACHE.has(s.id)) ALWAYS_CACHE.set(s.id, (s.always || []).map((p) => new RegExp(norm(p), "i")));
    return ALWAYS_CACHE.get(s.id);
  }

  const COMBO_CACHE = new Map();
  function comboRegexes(s) {
    if (!COMBO_CACHE.has(s.id)) COMBO_CACHE.set(s.id, s.combo.map((p) => new RegExp(norm(p), "i")));
    return COMBO_CACHE.get(s.id);
  }

  function detectSymptoms(phrase) {
    const text = norm(phrase);
    const found = [];
    if (!text) return found;
    const clauses = text.split(/[.,;!?।\n]+|\s(?:lekin|magar|but|लेकिन|मगर|परंतु)\s/).map((c) => c.trim()).filter(Boolean);
    const seen = new Set();
    for (const clause of clauses) {
      for (const s of SYMPTOMS) {
        if (seen.has(s.id)) continue;
        let present = alwaysRegexes(s).some((re) => re.test(clause));
        if (!present && s.combo) {
          for (const re of comboRegexes(s)) {
            const m = re.exec(clause);
            if (m && !isNegated(clause, { index: m.index, length: m[0].length }, !!s.redFlag)) { present = true; break; }
          }
        }
        if (!present) {
          for (const [terms, isDev] of [[s.latin, false], [s.dev, true]]) {
            for (const term of terms) {
              const hit = findTerm(clause, term, isDev);
              if (hit && !isNegated(clause, hit, !!s.redFlag)) { present = true; break; }
            }
            if (present) break;
          }
        }
        if (present) { seen.add(s.id); found.push({ id: s.id, label: s.label, redFlag: !!s.redFlag }); }
      }
    }
    // Generic "pain" is redundant when a specific pain was found.
    if (found.some((f) => f.id === "chest" || f.id === "headache")) {
      return found.filter((f) => f.id !== "pain");
    }
    return found;
  }

  function parseTime(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
  }

  function formatTime(minutes) {
    const h24 = Math.floor(minutes / 60) % 24;
    const mm = String(minutes % 60).padStart(2, "0");
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${mm} ${h24 < 12 ? "AM" : "PM"}`;
  }

  /** taken | overdue | due | upcoming */
  function doseStatus(med, nowMinutes, todayKey) {
    if (med.takenOn && med.takenOn === todayKey) return "taken";
    const t = parseTime(med.time);
    if (nowMinutes >= t + DOSE_GRACE_MIN) return "overdue";
    if (nowMinutes >= t - DUE_WINDOW_MIN) return "due";
    return "upcoming";
  }

  function stockDays(med) {
    const perDay = Math.max(1, Number(med.dosesPerDay) || 1);
    return Math.floor((Number(med.stockLeft) || 0) / perDay);
  }

  const SUMMARY = {
    LOW: { hi: "सब सामान्य दिख रहा है अम्मा। अपना ध्यान रखिए।",
           roman: "Sab samanya dikh raha hai Amma. Apna dhyan rakhiye." },
    WATCH: { hi: "अम्मा, आज थोड़ा ध्यान रखिए। आराम कीजिए, परिवार आपसे बात करेगा।",
             roman: "Amma, aaj thoda dhyan rakhiye. Aaram kijiye, parivar aapse baat karega." },
    HIGH: { hi: "अम्मा, आपकी रीडिंग पर ध्यान देना ज़रूरी है। कृपया आज ही परिवार या डॉक्टर से बात कीजिए।",
            roman: "Amma, aapki reading par dhyan dena zaroori hai. Kripya aaj hi parivar ya doctor se baat kijiye." },
    URGENT: { hi: "अम्मा, यह गंभीर हो सकता है। अभी 112 पर फ़ोन कीजिए या किसी को पास बुलाइए।",
              roman: "Amma, yeh gambhir ho sakta hai. Abhi 112 par phone kijiye ya kisi ko paas bulaiye." }
  };

  /**
   * @param {object} input { vitals, medicines, checkInText, nowMinutes, todayKey, nowMs }
   */
  function computeRisk(input) {
    const vitals = input.vitals || {};
    const meds = Array.isArray(input.medicines) ? input.medicines : [];
    const nowMinutes = Number.isFinite(input.nowMinutes) ? input.nowMinutes : 12 * 60;
    const todayKey = input.todayKey || "";
    const factors = [];
    const redFlags = [];
    const add = (label, points) => factors.push({ label, points });

    // Baseline context comes from the profile the family entered — never assumed.
    const profile = input.profile || {};
    if (profile.livesAlone === true) add("Lives alone (profile) — nobody present to notice a problem", 10);
    if (meds.length >= 5) add(`Takes ${meds.length} daily medicines (profile) — higher interaction / miss risk`, 5);

    // 1. Medicines — only doses whose time has passed (+grace) count as missed.
    const statuses = meds.map((m) => ({ med: m, status: doseStatus(m, nowMinutes, todayKey) }));
    const overdue = statuses.filter((s) => s.status === "overdue").map((s) => s.med);
    overdue.forEach((m) => add(`Dose not confirmed: ${m.name}${m.time ? ` (due ${formatTime(parseTime(m.time))})` : ""}`, 15));

    const lowStock = meds.filter((m) => stockDays(m) <= LOW_STOCK_DAYS);
    lowStock.slice(0, 2).forEach((m) => add(`Refill needed: ${m.name} (${stockDays(m)} day(s) left)`, 5));

    // 2. Blood pressure
    const sys = Number(vitals.bpSys), dia = Number(vitals.bpDia);
    if (Number.isFinite(sys) && Number.isFinite(dia)) {
      if (sys >= 180 || dia >= 120) {
        add(`Very high BP ${sys}/${dia} mmHg (≥180/120)`, 40);
        redFlags.push(`very high BP ${sys}/${dia} mmHg`);
      } else if (sys >= 160 || dia >= 100) add(`High BP ${sys}/${dia} mmHg (≥160/100)`, 25);
      else if (sys >= 140 || dia >= 90) add(`Elevated BP ${sys}/${dia} mmHg (≥140/90)`, 12);
      if (sys > 0 && sys < 90) add(`Low BP ${sys}/${dia} mmHg (systolic <90, fall risk)`, 25);
    }

    // 3. Blood sugar — low sugar is often more dangerous than high in elders on Metformin/insulin.
    const sugar = Number(vitals.sugar);
    if (Number.isFinite(sugar) && sugar > 0) {
      if (sugar < 54) { add(`Very low sugar ${sugar} mg/dL (<54)`, 40); redFlags.push(`very low sugar ${sugar} mg/dL`); }
      else if (sugar < 70) add(`Low sugar ${sugar} mg/dL (<70)`, 35);
      else if (sugar >= 300) add(`Very high sugar ${sugar} mg/dL (≥300)`, 30);
      else if (sugar >= 180) add(`High sugar ${sugar} mg/dL (≥180)`, 15);
    }

    // 4. Voice / text check-in symptoms
    const symptoms = detectSymptoms(input.checkInText);
    symptoms.filter((s) => s.redFlag).forEach((s) => {
      add(`Red-flag symptom reported: ${s.label}`, 40);
      redFlags.push(s.label);
    });
    const minor = symptoms.filter((s) => !s.redFlag);
    minor.slice(0, 2).forEach((s) => add(`Symptom reported: ${s.label}`, 15));

    // 5. Data freshness
    if (vitals.updatedAt && Number.isFinite(input.nowMs)) {
      const ageH = (input.nowMs - Date.parse(vitals.updatedAt)) / 36e5;
      if (ageH > 24) add(`Vitals not updated for ${Math.floor(ageH)} hours`, 5);
    }

    const raw = factors.reduce((sum, f) => sum + f.points, 0);
    const score = Math.min(99, Math.max(5, raw));

    let level = score >= 70 ? "HIGH" : score >= 35 ? "WATCH" : "LOW";
    if (redFlags.length) level = "URGENT";

    const reasons = factors.map((f) => f.label);
    const explanation = level === "URGENT"
      ? `Red flag: ${redFlags.join(" + ")}. Seek emergency help now (112). Rule-based prompt, not a diagnosis.`
      : reasons.length
        ? `Signals: ${reasons.join(" + ")}. Rule-based prompt for human follow-up, not a diagnosis.`
        : "All due doses confirmed, readings in the usual range, check-in normal.";

    return {
      score, level, factors, redFlags, symptoms, explanation,
      overdue: overdue.map((m) => m.name),
      doseStatuses: statuses.map((s) => ({ id: s.med.id, name: s.med.name, status: s.status })),
      actions: buildActions(level, { sugar, sys, overdue, lowStock }),
      summary: SUMMARY[level]
    };
  }

  function buildActions(level, ctx) {
    const doseLine = "Check any pending dose against the prescription label. Never double a missed dose without asking the doctor or pharmacist.";
    const actions = [];
    if (level === "URGENT") {
      actions.push("Call 112 now, or take her to the nearest emergency facility.");
      actions.push("Do not leave her alone. Keep her seated or lying down.");
      actions.push("Then inform family and the local ASHA / neighbour.");
    } else if (level === "HIGH") {
      actions.push("Family / ASHA: contact Amma now and arrange an in-person check today.");
      actions.push("Share the doctor brief with the PHC or treating doctor today.");
      if (ctx.overdue.length) actions.push(doseLine);
    } else if (level === "WATCH") {
      actions.push("Family: call Amma today and ask how she feels.");
      actions.push("Re-check BP after 5 minutes of seated rest and log it.");
      if (ctx.overdue.length) actions.push(doseLine);
    } else {
      actions.push("Continue the usual routine and the evening check-in.");
    }
    if (ctx.sugar > 0 && ctx.sugar < 70) {
      actions.push("Low sugar: if she is awake and can swallow, follow her doctor's low-sugar plan (commonly 15 g fast sugar, re-check in 15 minutes).");
    }
    if (ctx.lowStock.length) actions.push(`Refill soon: ${ctx.lowStock.map((m) => m.name).join(", ")} (Jan Aushadhi Kendra generics are typically 50–80% cheaper).`);
    return actions;
  }

  return { SYMPTOMS, detectSymptoms, computeRisk, doseStatus, stockDays, parseTime, formatTime, SUMMARY, DOSE_GRACE_MIN };
});
