/* SevaSetu X v7 — browser app. All data is fictional; kept in this browser, and shared between devices only after you link a family code. */
"use strict";

const STORAGE_KEY = "sevasetu_x_state_v7";
const PREF_KEY = "sevasetu_x_prefs_v7";
const SCHEMA_VERSION = 7;
const R = window.SevaRisk;
const $ = (id) => document.getElementById(id);

// ---------- helpers ----------
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}
function localDateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function realMinutes() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function nowMinutes() { return Number.isFinite(state.demoClockMinutes) ? state.demoClockMinutes : realMinutes(); }
function timeLabel() { return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
function phoneDigits(p) { return String(p || "").replace(/[^\d+]/g, ""); }
function validPhone(p) { return /^\+[1-9]\d{7,14}$/.test(phoneDigits(p)); }

const REPLIES = {
  intro:    { hi: "नमस्ते अम्मा! मैं सेवा दीदी हूँ। आज आप कैसा महसूस कर रही हैं?", roman: "Namaste Amma! Main Seva Didi hoon. Aaj aap kaisa mehsoos kar rahi hain?" },
  positive: { hi: "बहुत अच्छा अम्मा! आपका चेक-इन दर्ज हो गया है।", roman: "Bahut achha Amma! Aapka check-in darj ho gaya hai." },
  care:     { hi: "अम्मा, आज आराम कीजिए। थोड़ी देर बाद बीपी जाँच लीजिए। ज़रूरत हो तो परिवार या डॉक्टर से बात कीजिए।", roman: "Amma, aaj aaram kijiye. Thodi der baad BP jaanch lijiye. Zarurat ho to parivar ya doctor se baat kijiye." },
  dizzy:    { hi: "अम्मा, कृपया अभी बैठ जाइए या लेट जाइए। अकेले मत चलिए। परिवार को फ़ोन करने का बटन नीचे है।", roman: "Amma, kripya abhi baith jaiye ya let jaiye. Akele mat chaliye. Parivar ko phone karne ka button neeche hai." },
  urgent:   { hi: "अम्मा, यह गंभीर हो सकता है। अभी 112 पर फ़ोन कीजिए या किसी को पास बुलाइए।", roman: "Amma, yeh gambhir ho sakta hai. Abhi 112 par phone kijiye ya kisi ko paas bulaiye." },
  dose:     { hi: "शाबाश अम्मा! दवा दर्ज हो गई।", roman: "Shabaash Amma! Dawa darj ho gayi." }
};

// ---------- state ----------
function buildDefaultState() {
  const today = localDateKey();
  const days = [];
  for (let i = 6; i >= 1; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    days.push(d.toLocaleDateString("en-IN", { weekday: "short" }));
  }
  const sys = [134, 138, 142, 136, 145, 141];
  const nowIso = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    familyCode: "",
    syncVersion: 0,
    profile: { livesAlone: true },
    elderName: "Savita Devi, 72",
    vitals: { bpSys: 148, bpDia: 92, sugar: 132, sugarType: "Fasting", updatedAt: nowIso, appointment: "District Hospital / PHC — Thu 11:00 AM" },
    bpHistory: [...days.map((day, i) => ({ day, sys: sys[i] })), { day: "Today", sys: 148 }],
    medicines: [
      { id: "m1", name: "Amlodipine 5mg", purpose: "BP", purposeHi: "बीपी", visualHint: "Small white round • Strip #1", time: "08:00", dosesPerDay: 1, takenOn: today, stockLeft: 6 },
      { id: "m2", name: "Metformin 500mg", purpose: "Sugar", purposeHi: "शुगर", visualHint: "White oval • Strip #2", time: "13:30", dosesPerDay: 1, takenOn: null, stockLeft: 4 },
      { id: "m3", name: "Atorvastatin 10mg", purpose: "Cholesterol", purposeHi: "कोलेस्ट्रॉल", visualHint: "Light yellow round • Strip #3", time: "21:00", dosesPerDay: 1, takenOn: null, stockLeft: 18 }
    ],
    careCircle: [
      { id: "c1", name: "Ramesh", role: "Son • works in Pune", points: 145, note: "Evening call + vitals check" },
      { id: "c2", name: "Priya", role: "Daughter • Bhopal", points: 130, note: "Morning dose check + refills" },
      { id: "c3", name: "Sunita Didi", role: "Neighbour / ASHA", points: 120, note: "In-person BP check & walk" }
    ],
    contact: { name: "Ramesh (Son)", phone: "" },
    lastCheckIn: { text: "Aaj thoda thakan lag rahi hai", at: nowIso },
    reply: REPLIES.intro,
    demoClockMinutes: null,
    auditLogs: [
      { time: "Today, 08:05 AM", channel: "Medication", message: "Amlodipine 5mg confirmed by Amma (tap)." },
      { time: "Today, 02:35 PM", channel: "Care flag", message: "Metformin 500mg not confirmed 60 min after due time — family flag raised." }
    ]
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.schemaVersion === SCHEMA_VERSION && Array.isArray(s.medicines) && s.vitals && Array.isArray(s.auditLogs)) return s;
    }
  } catch (err) { console.warn("Stored state unreadable; using fresh demo data.", err); }
  return buildDefaultState();
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* private mode: memory only */ }
  if (typeof scheduleSyncPush === "function") scheduleSyncPush();
}
function loadPrefs() { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } }
function savePrefs(p) { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch { /* ignore */ } }

let state = loadState();
const prefs = loadPrefs();
let lastRisk = null;
let sosTimerId = null;
let sosLocationText = "";

function addAuditLog(channel, message) {
  state.auditLogs.unshift({ time: `Today, ${timeLabel()}`, channel, message });
  state.auditLogs = state.auditLogs.slice(0, 40);
}

function currentRisk() {
  return R.computeRisk({
    vitals: state.vitals,
    medicines: state.medicines,
    profile: state.profile || {},
    checkInText: state.lastCheckIn?.text || "",
    nowMinutes: nowMinutes(),
    todayKey: localDateKey(),
    nowMs: Date.now()
  });
}

// ---------- speech ----------
function speakHindi(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "hi-IN";
  utter.rate = 0.9;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith("hi"));
  if (voice) utter.voice = voice;
  window.speechSynthesis.speak(utter);
}

// ---------- render ----------
function renderAll() {
  const today = localDateKey();
  state.bpHistory[state.bpHistory.length - 1].sys = Number(state.vitals.bpSys) || 0;
  const risk = (lastRisk = currentRisk());
  saveState();

  // clock
  const demo = Number.isFinite(state.demoClockMinutes);
  $("clockBadge").textContent = demo ? `Demo time: ${R.formatTime(state.demoClockMinutes)}` : `Clock: live ${R.formatTime(realMinutes())}`;
  $("clockBadge").className = `pill ${demo ? "pill-amber" : "pill-muted"}`;
  $("liveClockBtn").classList.toggle("hidden", !demo);
  $("elderClockText").textContent = `${R.formatTime(nowMinutes())}${demo ? " (demo time)" : ""}`;
  $("familyCodeInput").value = state.familyCode;
  $("livesAloneChk").checked = !(state.profile && state.profile.livesAlone === false);

  // banner
  const cls = { LOW: "risk-low", WATCH: "risk-watch", HIGH: "risk-high", URGENT: "risk-urgent" }[risk.level];
  $("riskBanner").className = `risk-banner ${cls}`;
  $("riskLevelText").textContent = risk.level;
  $("riskScoreText").textContent = `(score ${risk.score}/100)`;
  $("riskExplanationText").textContent = risk.explanation;
  $("riskSummaryHi").textContent = risk.summary.hi;
  $("urgentCallBar").classList.toggle("hidden", risk.level !== "URGENT");
  $("factorTableBody").innerHTML = risk.factors.map((f) =>
    `<tr><td>${escapeHtml(f.label)}</td><td class="num">+${f.points}</td></tr>`).join("") +
    `<tr class="total"><td>Total (capped 5–99)${risk.redFlags.length ? " • red flag forces URGENT" : ""}</td><td class="num">${risk.score}</td></tr>`;
  $("actionList").innerHTML = risk.actions.map((a) => `<li>${escapeHtml(a)}</li>`).join("");

  // family call links
  const hasPhone = validPhone(state.contact.phone);
  for (const id of ["sosFamilyCall", "urgentFamilyCall"]) {
    const a = $(id);
    a.href = hasPhone ? `tel:${phoneDigits(state.contact.phone)}` : "#";
    a.textContent = `📞 Call ${state.contact.name || "family"}`;
    a.classList.toggle("hidden", !hasPhone);
  }
  $("sosNoContact").classList.toggle("hidden", hasPhone);

  // Seva Didi
  $("sevaDidiReplyBox").innerHTML =
    `<div class="mini-title">Seva Didi says</div><div class="hi reply-hi" lang="hi">${escapeHtml(state.reply.hi)}</div>` +
    `<div class="med-meta">${escapeHtml(state.reply.roman)}</div>` +
    `<button id="replaySpeechBtn" class="btn btn-ghost btn-sm mt-12" type="button">🔊 Suniye (listen again)</button>`;

  // medicines (elder)
  const statuses = Object.fromEntries(risk.doseStatuses.map((d) => [d.id, d.status]));
  const takenCount = state.medicines.filter((m) => statuses[m.id] === "taken").length;
  const dueSoFar = state.medicines.filter((m) => statuses[m.id] !== "upcoming").length;
  const overdueCount = risk.overdue.length;
  $("adherenceSummaryBadge").textContent = `${takenCount}/${state.medicines.length} taken${overdueCount ? ` • ${overdueCount} overdue` : ""}`;
  $("adherenceSummaryBadge").className = `badge ${overdueCount ? "badge-amber" : "badge-emerald"}`;

  const statusUi = {
    taken: ["badge-emerald", "Taken ✓", "ली गई"],
    overdue: ["badge-red", "Overdue", "छूट गई"],
    due: ["badge-amber", "Due now", "अभी लेनी है"],
    upcoming: ["badge-muted", "Later", "बाद में"]
  };
  $("elderMedList").innerHTML = state.medicines.map((m) => {
    const st = statuses[m.id];
    const [badge, en, hi] = statusUi[st];
    const taken = st === "taken";
    return `<div class="med-item med-${st}">
      <div>
        <div class="med-title">${escapeHtml(m.name)} <span class="med-purpose">${escapeHtml(m.purpose)} • <span class="hi">${escapeHtml(m.purposeHi)}</span></span></div>
        <div class="med-meta">⏰ ${R.formatTime(R.parseTime(m.time))} • ${escapeHtml(m.visualHint)}</div>
      </div>
      <div class="med-actions">
        <span class="badge ${badge}">${en} <span class="hi">${hi}</span></span>
        <button class="btn ${taken ? "btn-ghost btn-sm" : "btn-primary btn-lg"}" data-action="toggle-dose" data-med-id="${escapeHtml(m.id)}" type="button">
          ${taken ? "Undo" : "✓ दवा ली / Taken"}
        </button>
      </div>
    </div>`;
  }).join("");

  $("expectedMedSelect").innerHTML = state.medicines.map((m) =>
    `<option value="${escapeHtml(m.id)}">Expected: ${escapeHtml(m.name)} (${escapeHtml(m.visualHint)})</option>`).join("");
  if (prefs.expectedMed) $("expectedMedSelect").value = prefs.expectedMed;

  // family stats
  $("famAdherenceStat").textContent = `${takenCount} of ${dueSoFar || 0} due`;
  $("adherenceProgressBar").style.width = `${dueSoFar ? Math.round((takenCount / dueSoFar) * 100) : 100}%`;
  $("famAdherenceSub").textContent = overdueCount ? `Overdue: ${risk.overdue.join(", ")}` : "No overdue doses";
  $("famVitalsStat").textContent = `${state.vitals.bpSys}/${state.vitals.bpDia}`;
  $("famSugarStat").textContent = `Sugar ${state.vitals.sugar} mg/dL (${state.vitals.sugarType}) • updated ${new Date(state.vitals.updatedAt).toLocaleString([], { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}`;
  $("famRiskStat").textContent = risk.level;
  $("famRiskStat").className = `stat-value level-${risk.level.toLowerCase()}`;
  $("famRiskSub").textContent = `Score ${risk.score}/100 • rule-based, explainable`;
  const soonest = [...state.medicines].sort((a, b) => R.stockDays(a) - R.stockDays(b))[0];
  $("famRefillStat").textContent = `${R.stockDays(soonest)} days`;
  $("famRefillSub").textContent = `${soonest.name} • ${soonest.stockLeft} tablets left`;

  // vitals form
  $("bpSysInput").value = state.vitals.bpSys;
  $("bpDiaInput").value = state.vitals.bpDia;
  $("sugarInput").value = state.vitals.sugar;
  $("sugarTypeInput").value = state.vitals.sugarType || "Fasting";
  $("apptInput").value = state.vitals.appointment;

  renderBpChart();

  // care circle
  $("careCircleList").innerHTML = [...state.careCircle].sort((a, b) => b.points - a.points).map((c, i) =>
    `<div class="leader-item">
      <div><div class="med-title">#${i + 1} ${escapeHtml(c.name)} <span class="med-purpose">${escapeHtml(c.role)}</span></div>
      <div class="med-meta">${escapeHtml(c.note)}</div></div>
      <div class="med-actions"><span class="badge badge-emerald">${c.points} pts</span>
      <button class="btn btn-ghost btn-sm" data-action="log-care" data-care-id="${escapeHtml(c.id)}" type="button">+ Log check-in</button></div>
    </div>`).join("");

  // stock
  $("stockList").innerHTML = state.medicines.map((m) => {
    const d = R.stockDays(m);
    const [badge, text] = d <= 2 ? ["badge-red", `Refill now • ${d} day(s)`] : d <= 7 ? ["badge-amber", `Refill soon • ${d} days`] : ["badge-emerald", `${d} days left`];
    return `<div class="stock-item">
      <div><div class="med-title">${escapeHtml(m.name)}</div>
      <div class="med-meta">${m.stockLeft} tablets • ${m.dosesPerDay}/day • ask for the Jan Aushadhi generic</div></div>
      <div class="med-actions"><span class="badge ${badge}">${text}</span>
      <button class="btn btn-ghost btn-sm" data-action="refill" data-med-id="${escapeHtml(m.id)}" type="button">+15 refilled</button></div>
    </div>`;
  }).join("");

  // contact form
  if (document.activeElement !== $("contactNameInput")) $("contactNameInput").value = state.contact.name;
  if (document.activeElement !== $("contactPhoneInput")) $("contactPhoneInput").value = state.contact.phone;

  // doctor brief
  $("doctorBriefBox").innerHTML = buildDoctorBriefHtml(risk, statuses);

  // audit
  $("auditLogList").innerHTML = state.auditLogs.map((e) =>
    `<div class="audit-item"><div><div class="med-title">[${escapeHtml(e.channel)}] ${escapeHtml(e.message)}</div>
    <div class="med-meta">${escapeHtml(e.time)}</div></div></div>`).join("");
}

function bpStats() {
  const vals = state.bpHistory.map((p) => Number(p.sys) || 0);
  const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  return { avg, max: Math.max(...vals), min: Math.min(...vals), high: vals.filter((v) => v >= 140).length, n: vals.length };
}

function renderBpChart() {
  const W = 360, H = 150, top = 18, bottom = 124, lo = 100, hi = 190;
  const y = (v) => bottom - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (bottom - top);
  const slot = W / state.bpHistory.length;
  const bars = state.bpHistory.map((p, i) => {
    const v = Number(p.sys) || 0;
    const c = v >= 160 ? "bar-high" : v >= 140 ? "bar-elevated" : "bar-ok";
    const x = i * slot + slot * 0.2, w = slot * 0.6, yy = y(v);
    return `<rect class="${c}" x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${w.toFixed(1)}" height="${(bottom - yy).toFixed(1)}" rx="4"/>
      <text class="bar-val" x="${(x + w / 2).toFixed(1)}" y="${(yy - 4).toFixed(1)}" text-anchor="middle">${v}</text>
      <text class="bar-day" x="${(x + w / 2).toFixed(1)}" y="${bottom + 16}" text-anchor="middle">${escapeHtml(p.day)}</text>`;
  }).join("");
  const t = y(140).toFixed(1);
  $("bpTrendChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <line class="threshold" x1="0" x2="${W}" y1="${t}" y2="${t}"/>
    ${bars}</svg>`;
  const s = bpStats();
  $("bpTrendSummary").textContent = `Dashed line = 140 mmHg. 7-day average ${s.avg} mmHg • highest ${s.max} • at or above 140 on ${s.high} of ${s.n} days.`;
}

function buildDoctorBriefHtml(risk, statuses) {
  const s = bpStats();
  const v = state.vitals;
  const doseLines = state.medicines.map((m) => `${escapeHtml(m.name)} (${R.formatTime(R.parseTime(m.time))}): <strong>${statuses[m.id]}</strong>`).join("<br/>");
  const symptoms = risk.symptoms.length ? risk.symptoms.map((x) => x.label).join(", ") : "none reported";
  const questions = [];
  if (s.high >= 3) questions.push(`Systolic BP ≥140 on ${s.high} of ${s.n} days — is the current BP plan adequate?`);
  if (risk.overdue.length) questions.push("Doses being missed or late — could the schedule be simplified?");
  if (Number(v.sugar) >= 180 || Number(v.sugar) < 70) questions.push(`Sugar reading ${v.sugar} mg/dL (${escapeHtml(v.sugarType)}) — what range should the family watch for?`);
  if (risk.symptoms.length) questions.push(`Reported: ${escapeHtml(symptoms)} — what warning signs need urgent care?`);
  if (!questions.length) questions.push("Any change to follow-up frequency?");
  return `
    <strong>Patient:</strong> ${escapeHtml(state.elderName)} — fictional demo record<br/>
    <strong>Generated:</strong> ${escapeHtml(new Date().toLocaleString())}<br/>
    <strong>Care flag (non-diagnostic):</strong> ${risk.level} (${risk.score}/100) — ${escapeHtml(risk.explanation)}<br/>
    <strong>Latest vitals:</strong> BP ${escapeHtml(v.bpSys)}/${escapeHtml(v.bpDia)} mmHg • sugar ${escapeHtml(v.sugar)} mg/dL (${escapeHtml(v.sugarType)})<br/>
    <strong>7-day systolic:</strong> avg ${s.avg}, range ${s.min}–${s.max}, ≥140 on ${s.high}/${s.n} days<br/>
    <strong>Today's doses:</strong><br/>${doseLines}<br/>
    <strong>Last check-in:</strong> “${escapeHtml(state.lastCheckIn.text)}” — symptoms: ${escapeHtml(symptoms)}<br/>
    <strong>Next consultation:</strong> ${escapeHtml(v.appointment)}<br/>
    <strong>Questions for the doctor:</strong><ol>${questions.map((q) => `<li>${q}</li>`).join("")}</ol>
    <em class="med-meta">Family-entered demo data. Not a clinical record.</em>`;
}

function buildAlertPayload(extra = "") {
  const r = currentRisk();
  const v = state.vitals;
  return [
    "[SevaSetu X care alert]",
    `Elder: ${state.elderName}`,
    `Care flag: ${r.level} (${r.score}/100)`,
    `Why: ${r.explanation}`,
    `BP ${v.bpSys}/${v.bpDia} mmHg | Sugar ${v.sugar} mg/dL (${v.sugarType})`,
    `Last check-in: "${state.lastCheckIn.text}"`,
    r.overdue.length ? `Doses not confirmed: ${r.overdue.join(", ")}` : "All due doses confirmed",
    `Please: ${r.actions[0]}`,
    extra,
    sosLocationText,
    "(Sent manually from the SevaSetu X demo. Not an emergency service — call 112 in an emergency.)"
  ].filter(Boolean).join("\n");
}

// ---------- modals (focus-managed, Esc to close) ----------
let lastFocus = null;
function openModal(el) {
  lastFocus = document.activeElement;
  el.classList.remove("hidden");
  const first = el.querySelector("a[href]:not(.hidden), button:not(.hidden)");
  if (first) first.focus();
}
function closeModal(el) {
  el.classList.add("hidden");
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}
document.addEventListener("keydown", (e) => {
  const open = [$("alertModal"), $("sosModal")].find((m) => !m.classList.contains("hidden"));
  if (!open) return;
  if (e.key === "Escape") { open === $("sosModal") ? cancelSos() : closeModal(open); return; }
  if (e.key === "Tab") {
    const items = [...open.querySelectorAll("a[href], button, input, select, summary")].filter((n) => n.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

function showAlertModal(msg, urgent = false) {
  $("alertMessageBody").textContent = msg;
  updateShareLinks(urgent);
  $("smsStatus").textContent = "";
  if (validPhone(state.contact.phone)) $("emergencyPhoneInput").value = phoneDigits(state.contact.phone);
  openModal($("alertModal"));
}
function updateShareLinks(urgent) {
  const msg = $("alertMessageBody").textContent;
  const phone = validPhone(state.contact.phone) ? phoneDigits(state.contact.phone) : "";
  $("whatsappAlertLink").href = `https://wa.me/${phone.replace("+", "")}?text=${encodeURIComponent(msg)}`;
  $("smsAppAlertLink").href = `sms:${phone}?body=${encodeURIComponent(msg)}`;
  const subject = encodeURIComponent(`${urgent ? "URGENT " : ""}SevaSetu X care alert — ${state.elderName}`);
  $("mailtoAlertLink").href = `mailto:?subject=${subject}&body=${encodeURIComponent(msg)}`;
}

// ---------- SOS ----------
function openSosCountdown(reason) {
  let left = 10;
  $("sosCountdownNum").textContent = left;
  openModal($("sosModal"));
  clearInterval(sosTimerId);
  addAuditLog("SOS", `SOS screen opened${reason ? ` (${reason})` : ""}. Call buttons shown.`);
  saveState();
  sosTimerId = setInterval(() => {
    left -= 1;
    $("sosCountdownNum").textContent = Math.max(0, left);
    if (left <= 0) prepareSosMessage();
  }, 1000);
}
function prepareSosMessage() {
  clearInterval(sosTimerId);
  $("sosModal").classList.add("hidden");
  addAuditLog("SOS message ready", "Alert text prepared. A person must send it (WhatsApp / SMS / email). Nothing was sent automatically.");
  renderAll();
  showAlertModal(buildAlertPayload("EMERGENCY: please call her immediately."), true);
}
function cancelSos() {
  clearInterval(sosTimerId);
  closeModal($("sosModal"));
  addAuditLog("SOS cancelled", "Amma confirmed she is safe.");
  renderAll();
}

// ---------- check-in ----------
function handleVoiceCheckin(phrase) {
  const text = String(phrase || "").trim().slice(0, 300);
  if (!text) return;
  state.lastCheckIn = { text, at: new Date().toISOString() };
  const found = R.detectSymptoms(text);
  const red = found.filter((f) => f.redFlag);
  if (red.length) {
    state.reply = REPLIES.urgent;
    addAuditLog("Red-flag check-in", `"${text}" → ${red.map((f) => f.label).join(", ")}. SOS screen opened; nothing sent automatically.`);
  } else if (found.some((f) => f.id === "dizzy")) {
    state.reply = REPLIES.dizzy;
    addAuditLog("Symptom check-in", `"${text}" → dizziness. Family flag updated.`);
  } else if (found.length) {
    state.reply = REPLIES.care;
    addAuditLog("Symptom check-in", `"${text}" → ${found.map((f) => f.label).join(", ")}.`);
  } else {
    state.reply = REPLIES.positive;
    addAuditLog("Check-in", `"${text}" — no symptom words detected.`);
  }
  renderAll();
  speakHindi(state.reply.hi);
  if (red.length) openSosCountdown(red.map((f) => f.label).join(", "));
}

// ---------- scenarios ----------
function applyScenario(mode) {
  const today = localDateKey();
  const set = (m1, m2, m3) => { [m1, m2, m3].forEach((t, i) => { state.medicines[i].takenOn = t ? today : null; }); };
  const nowIso = new Date().toISOString();
  if (mode === "safe") {
    Object.assign(state.vitals, { bpSys: 124, bpDia: 80, sugar: 108, sugarType: "Fasting", updatedAt: nowIso });
    set(true, true, false); state.demoClockMinutes = 17 * 60;
    state.lastCheckIn = { text: "Sab badhiya hai, walk ho gayi", at: nowIso }; state.reply = REPLIES.positive;
    addAuditLog("Demo A", "Safe day: due doses taken, BP 124/80, positive check-in (demo time 5:00 PM).");
  } else if (mode === "watch") {
    Object.assign(state.vitals, { bpSys: 146, bpDia: 91, sugar: 138, sugarType: "Fasting", updatedAt: nowIso });
    set(true, false, false); state.demoClockMinutes = 15 * 60;
    state.lastCheckIn = { text: "Aaj thoda thakan lag rahi hai", at: nowIso }; state.reply = REPLIES.care;
    addAuditLog("Demo B", "Watch: Metformin overdue + fatigue + BP 146/91 (demo time 3:00 PM).");
  } else if (mode === "high") {
    Object.assign(state.vitals, { bpSys: 164, bpDia: 98, sugar: 192, sugarType: "After meal", updatedAt: nowIso });
    set(false, false, false); state.demoClockMinutes = 15 * 60;
    state.lastCheckIn = { text: "Mujhe chakkar aa raha hai", at: nowIso }; state.reply = REPLIES.dizzy;
    addAuditLog("Demo C", "High: dizziness + BP 164/98 + sugar 192 + 2 overdue doses (demo time 3:00 PM).");
  } else if (mode === "urgent") {
    Object.assign(state.vitals, { bpSys: 152, bpDia: 94, sugar: 140, sugarType: "Random", updatedAt: nowIso });
    set(true, true, false); state.demoClockMinutes = 18 * 60;
    state.lastCheckIn = { text: "Seene mein dard ho raha hai", at: nowIso }; state.reply = REPLIES.urgent;
    addAuditLog("Demo D", "Urgent: chest pain reported — red flag overrides score; 112 call button shown.");
  }
  renderAll();
  if (mode === "high" || mode === "urgent") openSosCountdown(mode === "urgent" ? "chest pain" : "high flag");
}

// ---------- events ----------
document.querySelectorAll(".scenario-btn").forEach((b) => b.addEventListener("click", () => applyScenario(b.dataset.scenario)));

$("liveClockBtn").addEventListener("click", () => { state.demoClockMinutes = null; addAuditLog("Clock", "Switched back to live time."); renderAll(); });

// ---------- family live sync (real cross-device, via the Node relay) ----------
const SYNC_KEYS = ["elderName", "vitals", "bpHistory", "medicines", "careCircle", "contact", "lastCheckIn", "reply", "auditLogs", "profile"];
let syncTimer = null, pushTimer = null, lastSyncedJson = "", applyingRemote = false;
const syncJson = () => JSON.stringify(SYNC_KEYS.map((k) => state[k]));
const syncPost = (p, body) => fetch(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
function setLinkText(t) { $("linkConfirmText").textContent = t; }

async function syncPushNow() {
  if (!state.familyCode) return;
  const json = syncJson();
  if (json === lastSyncedJson) return;
  const version = Date.now();
  try {
    const payload = {}; SYNC_KEYS.forEach((k) => { payload[k] = state[k]; });
    await syncPost("/api/family/push", { code: state.familyCode, version, state: payload });
    state.syncVersion = version; lastSyncedJson = json;
    setLinkText(`Live sync ON • code ${state.familyCode} • sent ${timeLabel()}`);
  } catch { setLinkText("Sync server not reachable — changes stay on this device."); }
}
function scheduleSyncPush() {
  if (!state.familyCode || applyingRemote) return;
  clearTimeout(pushTimer); pushTimer = setTimeout(syncPushNow, 400);
}
async function syncPullNow() {
  if (!state.familyCode) return;
  try {
    const r = await syncPost("/api/family/pull", { code: state.familyCode });
    if (!r.found) { await syncPushNow(); return; }
    if (r.version > (state.syncVersion || 0) && JSON.stringify(SYNC_KEYS.map((k) => r.state[k])) !== syncJson()) {
      applyingRemote = true;
      SYNC_KEYS.forEach((k) => { if (r.state[k] !== undefined) state[k] = r.state[k]; });
      state.syncVersion = r.version; lastSyncedJson = syncJson();
      renderAll(); applyingRemote = false;
      setLinkText(`Live sync ON • code ${state.familyCode} • updated from family device ${timeLabel()}`);
    } else if (r.version > (state.syncVersion || 0)) { state.syncVersion = r.version; }
  } catch { applyingRemote = false; setLinkText("Sync server not reachable — changes stay on this device."); }
}
function startSync() {
  clearInterval(syncTimer);
  if (!state.familyCode) return;
  lastSyncedJson = "";
  syncPullNow().then(syncPushNow);
  syncTimer = setInterval(syncPullNow, 4000);
}
function randomCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const b = crypto.getRandomValues(new Uint8Array(6));
  return [...b].map((x) => abc[x % abc.length]).join("");
}
$("newCodeBtn").addEventListener("click", () => { $("familyCodeInput").value = randomCode(); $("linkCodeBtn").click(); });
$("livesAloneChk").addEventListener("change", (e) => { state.profile = { ...(state.profile || {}), livesAlone: e.target.checked }; renderAll(); });
$("linkCodeBtn").addEventListener("click", async () => {
  const val = $("familyCodeInput").value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(val)) { setLinkText("Enter a 6-letter/digit code, or press New code."); return; }
  try { const h = await (await fetch("/api/health")).json(); if (!h.familySync) throw new Error("no sync"); }
  catch { setLinkText("Live sync needs the SevaSetu server (npm start). Without it, this is a demo-only link on this device."); return; }
  state.familyCode = val;
  addAuditLog("Family code", `Linked family code ${val} (live sync).`);
  setLinkText(`Linking ${val}…`);
  renderAll(); startSync();
});

// role tabs with arrow-key support
const tabs = [...document.querySelectorAll(".role-tab")];
function selectTab(tab) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    const panel = $(`view-${t.dataset.role}`);
    panel.classList.toggle("active", on);
    panel.hidden = !on;
  });
  prefs.tab = tab.dataset.role; savePrefs(prefs);
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => selectTab(t));
  t.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    next.focus(); selectTab(next);
  });
});

function applyBigText(on) {
  document.documentElement.classList.toggle("elder-big-text", on);
  $("toggleBigTextBtn").setAttribute("aria-pressed", String(on));
  $("toggleBigTextBtn").textContent = `Big text / बड़े अक्षर: ${on ? "ON" : "OFF"}`;
}
$("toggleBigTextBtn").addEventListener("click", () => {
  prefs.bigText = !prefs.bigText; savePrefs(prefs); applyBigText(prefs.bigText);
});

$("resetDemoBtn").addEventListener("click", () => {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  state = buildDefaultState();
  sosLocationText = "";
  $("aiSummaryBox").classList.add("hidden");
  $("aiSummaryStatus").textContent = "";
  $("pillPreviewWrap").classList.add("hidden");
  $("pillCheckResult").className = "status-box";
  $("pillCheckResult").textContent = "No photo loaded.";
  renderAll();
});

$("speakSummaryBtn").addEventListener("click", () => speakHindi(currentRisk().summary.hi));
$("previewAlertBtn").addEventListener("click", () => showAlertModal(buildAlertPayload()));
$("sosTriggerBtn").addEventListener("click", () => openSosCountdown("manual"));
$("elderHelpBtn").addEventListener("click", () => openSosCountdown("elder pressed HELP"));
$("prepareSosNowBtn").addEventListener("click", prepareSosMessage);
$("cancelSosBtn").addEventListener("click", cancelSos);
$("closeAlertModalBtn").addEventListener("click", () => closeModal($("alertModal")));
[$("alertModal"), $("sosModal")].forEach((m) => m.addEventListener("click", (e) => {
  if (e.target === m) (m === $("sosModal") ? cancelSos() : closeModal(m));
}));

document.querySelectorAll(".chip-btn").forEach((b) => b.addEventListener("click", () => {
  $("voicePhraseInput").value = b.dataset.phrase;
  handleVoiceCheckin(b.dataset.phrase);
}));
$("sendCheckinBtn").addEventListener("click", () => handleVoiceCheckin($("voicePhraseInput").value));
$("voicePhraseInput").addEventListener("keydown", (e) => { if (e.key === "Enter") handleVoiceCheckin(e.target.value); });

$("micListenBtn").addEventListener("click", () => {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    state.reply = { hi: "इस ब्राउज़र में माइक उपलब्ध नहीं है। कृपया बटन दबाइए।", roman: "Mic is not available in this browser. Please use the buttons (Chrome on Android works best)." };
    renderAll(); return;
  }
  const rec = new SpeechRec();
  rec.lang = "hi-IN";
  rec.interimResults = false;
  const btn = $("micListenBtn");
  btn.textContent = "🎤 Listening…"; btn.setAttribute("aria-pressed", "true");
  const done = () => { btn.textContent = "🎤 Mic"; btn.setAttribute("aria-pressed", "false"); };
  rec.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    $("voicePhraseInput").value = transcript;
    handleVoiceCheckin(transcript);
  };
  rec.onerror = (e) => { done(); state.reply = { hi: "आवाज़ समझ नहीं आई, फिर से बोलिए।", roman: `Could not hear clearly (${e.error}). Please try again or tap a button.` }; renderAll(); };
  rec.onend = done;
  rec.start();
});

// delegated buttons (rendered lists)
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) {
    if (e.target.id === "replaySpeechBtn") speakHindi(state.reply.hi);
    return;
  }
  const today = localDateKey();
  if (btn.dataset.action === "toggle-dose") {
    const med = state.medicines.find((m) => m.id === btn.dataset.medId);
    if (!med) return;
    if (med.takenOn === today) {
      med.takenOn = null; med.stockLeft += 1;
      addAuditLog("Medication", `${med.name} un-marked (undo); stock restored.`);
    } else {
      med.takenOn = today; med.stockLeft = Math.max(0, med.stockLeft - 1);
      state.reply = REPLIES.dose;
      addAuditLog("Medication", `${med.name} confirmed taken at ${timeLabel()}.`);
      speakHindi(REPLIES.dose.hi);
    }
    renderAll();
  } else if (btn.dataset.action === "refill") {
    const med = state.medicines.find((m) => m.id === btn.dataset.medId);
    if (!med) return;
    med.stockLeft += 15;
    addAuditLog("Caretaker / ASHA", `Refilled +15 tablets of ${med.name}.`);
    renderAll();
  } else if (btn.dataset.action === "log-care") {
    const c = state.careCircle.find((x) => x.id === btn.dataset.careId);
    if (!c) return;
    c.points += 15;
    addAuditLog("Circle of care", `${c.name} logged a check-in (+15).`);
    renderAll();
  }
});

// pill preview (never claims identification)
function expectedMed() { return state.medicines.find((m) => m.id === $("expectedMedSelect").value) || state.medicines[0]; }
$("expectedMedSelect").addEventListener("change", (e) => { prefs.expectedMed = e.target.value; savePrefs(prefs); });
$("pillFileInput").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) { $("pillCheckResult").textContent = "Please choose an image file."; return; }
  const reader = new FileReader();
  reader.onload = () => {
    const med = expectedMed();
    $("pillPreviewWrap").classList.remove("hidden");
    $("pillPreviewImg").src = reader.result;
    $("pillCheckResult").className = "status-box status-alert";
    $("pillCheckResult").innerHTML = `<strong>NOT VERIFIED.</strong> Compare the photo yourself with: <em>${escapeHtml(med.visualHint)}</em> (${escapeHtml(med.name)}). This app cannot identify tablets. If unsure, do not take it — ask a pharmacist.`;
    addAuditLog("Photo preview", `Photo shown next to ${med.name} description; no identification performed.`);
    renderAll();
  };
  reader.readAsDataURL(file);
});
$("simRightPillBtn").addEventListener("click", () => {
  const med = expectedMed();
  $("pillCheckResult").className = "status-box status-ok";
  $("pillCheckResult").innerHTML = `<strong>DEMO SIMULATION ONLY:</strong> sample "match" screen for <em>${escapeHtml(med.name)}</em>. No recognition happened.`;
  addAuditLog("Pill demo", `Simulated match screen shown for ${med.name}.`);
  renderAll();
});
$("simWrongPillBtn").addEventListener("click", () => {
  const med = expectedMed();
  $("pillCheckResult").className = "status-box status-alert";
  $("pillCheckResult").innerHTML = `<strong>DEMO SIMULATION ONLY — "mismatch":</strong> shows how the app would stop Amma before taking an uncertain tablet for <em>${escapeHtml(med.name)}</em>.`;
  addAuditLog("Pill demo", `Simulated mismatch screen shown for ${med.name}.`);
  speakHindi("रुकिए अम्मा! यह दवा पक्की नहीं है। पहले फ़ार्मासिस्ट से पूछिए।");
  renderAll();
});

// vitals with plausibility checks
$("vitalsForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const sys = Number($("bpSysInput").value), dia = Number($("bpDiaInput").value), sugar = Number($("sugarInput").value);
  const err = !Number.isFinite(sys) || sys < 60 || sys > 260 ? "Systolic should be between 60 and 260."
    : !Number.isFinite(dia) || dia < 30 || dia > 160 ? "Diastolic should be between 30 and 160."
    : dia >= sys ? "Diastolic must be lower than systolic — please re-check the reading."
    : !Number.isFinite(sugar) || sugar < 20 || sugar > 600 ? "Sugar should be between 20 and 600 mg/dL." : "";
  $("vitalsError").textContent = err;
  if (err) return;
  Object.assign(state.vitals, {
    bpSys: sys, bpDia: dia, sugar, sugarType: $("sugarTypeInput").value,
    appointment: $("apptInput").value.trim() || state.vitals.appointment, updatedAt: new Date().toISOString()
  });
  addAuditLog("Vitals", `Logged BP ${sys}/${dia} mmHg, sugar ${sugar} mg/dL (${state.vitals.sugarType}).`);
  renderAll();
});

$("contactForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("contactNameInput").value.trim().slice(0, 60) || "Family";
  const phone = phoneDigits($("contactPhoneInput").value);
  if (phone && !validPhone(phone)) { $("contactError").textContent = "Use international format, e.g. +919876543210."; return; }
  $("contactError").textContent = "";
  state.contact = { name, phone };
  addAuditLog("Contact", phone ? `Emergency contact saved: ${name}.` : "Emergency contact number cleared.");
  renderAll();
});

// copy / print brief
async function copyText(text, feedbackEl, okMsg) {
  try { await navigator.clipboard.writeText(text); feedbackEl.textContent = okMsg; }
  catch { feedbackEl.textContent = "Copy blocked by browser — select the text and copy manually."; }
  setTimeout(() => { feedbackEl.textContent = ""; }, 3000);
}
$("copyDoctorBriefBtn").addEventListener("click", () => copyText($("doctorBriefBox").innerText, $("copyConfirmMsg"), "Doctor brief copied."));
$("printDoctorBriefBtn").addEventListener("click", () => {
  $("printArea").innerHTML = `<h1>SevaSetu X — pre-visit brief</h1>${$("doctorBriefBox").innerHTML}`;
  document.body.classList.add("print-brief");
  window.print();
});
window.addEventListener("afterprint", () => document.body.classList.remove("print-brief"));

$("copyAlertTextBtn").addEventListener("click", () => copyText($("alertMessageBody").textContent, $("alertCopyFeedback"), "Copied — paste into WhatsApp or SMS."));

$("getLocationBtn").addEventListener("click", () => {
  const status = $("alertCopyFeedback");
  if (!navigator.geolocation) { status.textContent = "Location not supported here; the text alert still works."; return; }
  status.textContent = "Waiting for location permission…";
  navigator.geolocation.getCurrentPosition((pos) => {
    sosLocationText = `Location: https://maps.google.com/?q=${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
    const body = $("alertMessageBody");
    if (!body.textContent.includes("Location:")) body.textContent += `\n${sosLocationText}`;
    updateShareLinks(false);
    status.textContent = "Location added to this message only (not stored).";
  }, (err) => { status.textContent = `Location unavailable (${err.message}). Text alert still works.`; },
  { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
});

$("sendSmsBtn").addEventListener("click", async () => {
  const phone = phoneDigits($("emergencyPhoneInput").value);
  const status = $("smsStatus");
  if (!$("smsConsentInput").checked) { status.textContent = "Please confirm you have the recipient's permission."; return; }
  if (!validPhone(phone)) { status.textContent = "Enter a valid number, e.g. +919876543210."; return; }
  status.textContent = "Submitting to the configured SMS provider…";
  try {
    const resp = await fetch("/api/send-sms", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: phone, message: $("alertMessageBody").textContent, consent: true, accessPin: $("smsAccessPinInput").value })
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(result.error || `HTTP ${resp.status}`);
    status.textContent = "Provider accepted the SMS. Acceptance is not proof it was read — still call if urgent.";
    addAuditLog("SMS", "Alert accepted by the configured SMS provider.");
    saveState();
  } catch (err) {
    status.textContent = `SMS not sent: ${err.message}. Use WhatsApp / SMS app / Copy instead.`;
  }
});

// AI summary (optional backend)
$("runAiSummaryBtn").addEventListener("click", async () => {
  const r = currentRisk();
  const status = $("aiSummaryStatus"), box = $("aiSummaryBox");
  status.textContent = "Contacting the local server…";
  try {
    const resp = await fetch("/api/ai-summary", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vitals: { bpSys: state.vitals.bpSys, bpDia: state.vitals.bpDia, sugar: state.vitals.sugar },
        missedDoses: r.overdue, checkIn: state.lastCheckIn.text
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
    const label = { gemini: `Gemini (${data.model || "server"})`, "safety-rule": "Safety rule — AI skipped for red flag", "local-fallback": "Local rules (Gemini not configured)" }[data.provider] || data.provider;
    box.innerHTML = `<div class="mini-title">${escapeHtml(label)}</div><div class="pre-wrap">${escapeHtml(data.summary)}</div>`;
    box.classList.remove("hidden");
    status.textContent = "Informational only — a clinician must review abnormal readings.";
    addAuditLog("AI summary", `Summary from ${label}. No diagnosis or medicine advice.`);
    saveState(); renderAll();
  } catch (err) {
    status.textContent = `Server not reachable (${err.message}). Start it with "npm start" — the local rule flag above keeps working offline.`;
  }
});

// backend status
fetch("/api/health").then((r) => r.json()).then((d) => {
  $("backendBadge").textContent = d.ok ? `Backend OK • Gemini ${d.geminiConfigured ? "on" : "off"} • SMS ${d.smsConfigured ? "on" : "off"}` : "Backend: offline";
  $("backendBadge").className = `pill ${d.ok ? "pill-emerald" : "pill-muted"}`;
}).catch(() => { $("backendBadge").textContent = "Offline mode • rules run in browser"; });

// keep live clock / dose statuses fresh
setInterval(() => { if (!Number.isFinite(state.demoClockMinutes)) renderAll(); }, 60 * 1000);
if ("speechSynthesis" in window) window.speechSynthesis.onvoiceschanged = () => {};

// boot
applyBigText(!!prefs.bigText);
const savedTab = tabs.find((t) => t.dataset.role === prefs.tab);
if (savedTab) selectTab(savedTab);
renderAll();
if (state.familyCode) startSync();
