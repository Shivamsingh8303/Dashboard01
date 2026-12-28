// Performance report: total score, breakup, reasons, actions and dashboard figures for a doer, a department or everyone.
// Every number and reason is calculated here from the daily rows. Nothing is guessed.
import { calcScore, fmtDate, MONTHS } from "../kpi.js";
import { soundsLike } from "./hindi.js";
import { describePeriod, matchName, parseDMY } from "./functions.js";

const day = (y, m, d) => new Date(y, m, d);
const dated = (r) => !isNaN(r.date) && r.date.getFullYear() <= 2100; // a mistyped date can become the year 45746
const int = (n) => Math.round(n).toLocaleString("en-IN");
const two = (n) => +n.toFixed(2);
const upper = (s) => String(s || "").trim().toUpperCase();
const monthName = (k) => `${MONTHS[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

// The sheet's score runs from 0 (best) to -100. As a percentage that is 100 to 0, which is what the rating uses.
export function ratingOf(score) {
  if (score == null) return "No score";
  const p = 100 + score;
  return p >= 90 ? "Excellent" : p >= 75 ? "Good" : p >= 60 ? "Average" : "Poor";
}

function total(rows) {
  const s = { planned: 0, onTime: 0, late: 0, pending: 0 };
  for (const r of rows) for (const k in s) s[k] += r[k];
  const score = s.planned > 0 ? calcScore(s.planned, s.onTime, s.late) : null;
  const notDone = Math.max(0, s.planned - s.onTime - s.late);
  return { ...s, notDone, score, percent: score == null ? null : two(100 + score), rating: ratingOf(score),
    lostPending: s.planned ? two((notDone / s.planned) * 100) : 0, lostLate: s.planned ? two((s.late / 2 / s.planned) * 100) : 0 };
}
const group = (rows, keyOf) => {
  const m = new Map();
  for (const r of rows) { const k = keyOf(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m].map(([key, list]) => ({ key, ...total(list) })).filter((x) => x.score != null);
};
const byMonth = (rows) => group(rows, (r) => monthKey(r.date)).sort((a, b) => a.key.localeCompare(b.key)).map((x) => ({ ...x, label: monthName(x.key) }));
const byDay = (rows) => group(rows, (r) => +r.date).sort((a, b) => a.key - b.key).map((x) => ({ ...x, label: fmtDate(new Date(x.key)) }));
const byYear = (rows) => group(rows, (r) => r.date.getFullYear()).sort((a, b) => a.key - b.key).map((x) => ({ ...x, label: String(x.key) }));
const byDoer = (rows) => group(rows, (r) => r.name).sort((a, b) => b.score - a.score || b.planned - a.planned).map((x) => ({ ...x, label: x.key }));
const byDept = (rows) => group(rows, (r) => upper(r.dept)).sort((a, b) => b.score - a.score).map((x) => ({ ...x, label: x.key }));
const BY = { month: ["Month", byMonth], day: ["Date", byDay], year: ["Year", byYear], doer: ["Doer", byDoer], department: ["Department", byDept] };

const cells = (x) => [x.score == null ? "-" : x.score.toFixed(2), x.percent == null ? "-" : `${x.percent.toFixed(1)}%`, x.rating, int(x.planned), int(x.onTime), int(x.late), int(x.pending)];
const COLS = ["Score", "Score %", "Rating", "Total", "On time", "Late", "Pending"];
const tableOf = (title, list) => ({ columns: [title, ...COLS], rows: list.map((x) => [x.label, ...cells(x)]) });

// { year, month } or { start, end } -> dates, never after today: work planned for later is not pending yet
function range(sel, now) {
  let { start = null, end = null } = sel, year = sel.year || null;
  const month = sel.month || null;
  if (month && !year) year = month > now.getMonth() + 1 ? now.getFullYear() - 1 : now.getFullYear();
  if (year) [start, end] = month ? [day(year, month - 1, 1), day(year, month, 0)] : [day(year, 0, 1), day(year, 11, 31)];
  if (!end || end > now) end = now;
  return { start, end, year, month };
}

function dataIssues(rows, invalid, t) {
  const out = [], seen = new Map();
  let mismatch = 0;
  for (const r of rows) {
    if (!r.planned) continue;
    if (r.planned !== r.onTime + r.late + r.pending) mismatch++;
    const k = `${r.name}|${r.dept}|${+r.date}`; seen.set(k, (seen.get(k) || 0) + 1);
  }
  const dup = [...seen.values()].filter((n) => n > 1).length;
  if (invalid) out.push(t(`${int(invalid)} rows me date khaali ya galat hai, isliye unhe nahi gina.`, `${int(invalid)} rows have a blank or wrong date and were left out.`));
  if (dup) out.push(t(`${int(dup)} din ki entry do baar hai (same doer, same date). Dono gini gayi hain, jaise dashboard me.`, `${int(dup)} days are entered twice (same doer, same date). Both are counted, as on the dashboard.`));
  if (mismatch) out.push(t(`${int(mismatch)} rows me on-time + late + pending ka jod Total se match nahi karta. Sheet check karein.`, `In ${int(mismatch)} rows, on time + late + pending does not add up to the total. Please check the sheet.`));
  return out;
}

// Reports stop at the last sheet sync: work planned after it would look pending only because the entry has not come in.
export function dataUpTo(asOf, today) {
  const d = new Date(Date.parse(asOf) + 5.5 * 3600_000); // IST, like todayIST
  const s = day(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return s < today ? s : today;
}

export function buildReport(all, sel, now, lang = "en") {
  const t = (hing, en) => (lang === "en" ? en : hing);
  const { start, end, year, month } = range(sel, now);
  const mine = all.filter((r) => (!sel.doer || r.name === sel.doer) && (!sel.dept || upper(r.dept) === upper(sel.dept)));
  const valid = mine.filter(dated);
  const rows = valid.filter((r) => (!start || r.date >= start) && r.date <= end);
  const active = rows.filter((r) => r.planned > 0);
  const first = active.reduce((m, r) => (!m || r.date < m ? r.date : m), null);
  const period = describePeriod(start || first, end);
  const sum = total(rows), who = sel.doer || (sel.dept ? `${upper(sel.dept)} department` : t("Sabhi doers", "All doers"));
  const base = { type: "report", lang, who, period, total: sum, sel: { doer: sel.doer || "", dept: sel.dept || "", year: year || "", month: month || "", start: !year && start ? fmtDate(start) : "", end: !year && sel.end ? fmtDate(sel.end) : "", by: sel.by || "" }, options: optionsOf(all, sel.dept, now) };
  if (start && start > now) return { ...base, period: describePeriod(start, sel.end || start), empty: true, text: t(`Data abhi ${fmtDate(now)} tak ka hai, isliye is period ki report nahi ban sakti.`, `The data is only up to ${fmtDate(now)}, so there is no report for this period yet.`) };
  if (sum.score == null) return { ...base, empty: true, text: t(`${who} ka ${period} me koi planned task nahi hai, isliye score nahi ban sakta.`, `${who} had no planned tasks in ${period}, so there is no score.`) };

  const months = byMonth(rows), days = byDay(rows), oneMonth = months.length <= 1;
  const doers = sel.doer ? [] : byDoer(rows);
  let by = Object.hasOwn(BY, sel.by || "") ? sel.by : "";
  if (sel.doer && (by === "doer" || by === "department")) by = "";
  if (by === "month" && oneMonth) by = "";
  by ||= oneMonth ? (sel.doer ? "day" : "doer") : "month";

  /* ---- reasons ---- */
  const good = [], bad = [], actions = [];
  const share = (n) => `${((n / sum.planned) * 100).toFixed(1)}%`, pts = (n) => n.toFixed(1), sc = (x) => `${x.score.toFixed(2)} (${x.percent.toFixed(1)}%)`;
  if (sum.onTime > 0) good.push(t(`${int(sum.planned)} me se ${int(sum.onTime)} tasks time par hue (${share(sum.onTime)}).`, `${int(sum.onTime)} of ${int(sum.planned)} tasks were done on time (${share(sum.onTime)}).`));
  const perfect = days.filter((d) => d.score >= 0).length;
  if (perfect) good.push(t(`${days.length} working days me se ${perfect} din sab kaam time par pura hua.`, `On ${perfect} of ${days.length} working days, everything was done on time.`));
  if (sum.lostPending > 0) bad.push(t(`${int(sum.planned)} me se ${int(sum.notDone)} tasks pure nahi hue. Isse ${pts(sum.lostPending)} points kate.`, `${int(sum.notDone)} of ${int(sum.planned)} tasks were not completed. This cost ${pts(sum.lostPending)} points.`));
  if (sum.lostLate > 0) bad.push(t(`${int(sum.late)} tasks late hue. Isse ${pts(sum.lostLate)} points kate.`, `${int(sum.late)} tasks were done late. This cost ${pts(sum.lostLate)} points.`));

  if (!oneMonth) {
    const order = [...months].sort((a, b) => b.score - a.score), best = order[0], worst = order.at(-1);
    if (best.score > worst.score) {
      good.push(t(`Sabse achha mahina ${best.label}: score ${sc(best)}, ${int(best.planned)} me se ${int(best.onTime)} on time.`, `Best month was ${best.label}: score ${sc(best)}, ${int(best.onTime)} of ${int(best.planned)} on time.`));
      bad.push(t(`Sabse kamzor mahina ${worst.label}: score ${sc(worst)}, ${int(worst.notDone)} pure nahi hue aur ${int(worst.late)} late.`, `Weakest month was ${worst.label}: score ${sc(worst)}, ${int(worst.notDone)} not completed and ${int(worst.late)} late.`));
    }
    let drop = null;
    for (let i = 1; i < months.length; i++) { const d = months[i].score - months[i - 1].score; if (d < -5 && (!drop || d < drop.d)) drop = { d, a: months[i - 1], b: months[i] }; }
    if (drop) bad.push(t(`Sabse badi girawat ${drop.a.label} se ${drop.b.label} me: ${drop.a.score.toFixed(2)} se ${drop.b.score.toFixed(2)}.`, `Biggest drop was from ${drop.a.label} to ${drop.b.label}: ${drop.a.score.toFixed(2)} to ${drop.b.score.toFixed(2)}.`));
  } else {
    const past = byMonth(valid.filter((r) => r.date <= now)), i = past.findIndex((m) => m.key === months[0].key), prev = past[i - 1];
    if (prev) {
      const d = sum.score - prev.score, line = t(`Pichhle active mahine ${prev.label} ka score ${prev.score.toFixed(2)} tha: ${Math.abs(d).toFixed(1)} points ${d > 0 ? "behtar" : "kam"}.`, `The previous active month, ${prev.label}, scored ${prev.score.toFixed(2)}: ${Math.abs(d).toFixed(1)} points ${d > 0 ? "better" : "lower"} now.`);
      if (Math.abs(d) >= 0.05) (d > 0 ? good : bad).push(line);
    }
    const low = [...days].sort((a, b) => b.notDone + b.late / 2 - (a.notDone + a.late / 2))[0];
    if (days.length > 1 && low.score < 0) bad.push(t(`Sabse zyada nuksan ${low.label} ko: ${int(low.planned)} me se ${int(low.notDone)} pure nahi hue, ${int(low.late)} late.`, `Most points were lost on ${low.label}: ${int(low.notDone)} of ${int(low.planned)} not completed, ${int(low.late)} late.`));
  }
  const loss = (x) => x.notDone + x.late / 2, lossAll = doers.reduce((s, x) => s + loss(x), 0);
  const heavy = lossAll > 0 && doers.length > 1 ? [...doers].sort((a, b) => loss(b) - loss(a)).slice(0, 3).filter((x) => loss(x) > 0) : [];
  if (heavy.length) {
    bad.push(t(`Sabse zyada points in doers se kate: ${heavy.map((x) => `${x.label} (${((loss(x) / lossAll) * 100).toFixed(0)}%)`).join(", ")}.`, `Most of the lost points came from: ${heavy.map((x) => `${x.label} (${((loss(x) / lossAll) * 100).toFixed(0)}%)`).join(", ")}.`));
    const top = doers[0];
    if (top.score > sum.score) good.push(t(`Sabse achha score ${top.label} ka: ${sc(top)}, ${int(top.planned)} tasks.`, `Best score: ${top.label} with ${sc(top)} on ${int(top.planned)} tasks.`));
  }
  if (!good.length) good.push(t("Is period me koi task time par nahi hua.", "No task was done on time in this period."));
  if (!bad.length) bad.push(t("Koi point nahi kata: sab kaam time par hua.", "No points were lost: everything was on time."));
  const unknown = t("Kaunsa task late hua, kitne din ka delay hua aur Remarks ki wajah: Reason data mein available nahi hai (dashboard ke data me har din ki sirf ginti aati hai).", "Which task was late, by how many days, and the reason in Remarks: not available in the data (the dashboard's data only has daily counts).");

  /* ---- actions: "what if" figures use the same formula ---- */
  if (sum.notDone > 0) actions.push(t(`Pehle ${int(sum.notDone)} adhure tasks pure karein. Late bhi pure hue to score ${sum.score.toFixed(2)} se ${calcScore(sum.planned, sum.onTime, sum.late + sum.notDone).toFixed(2)} ho jayega.`, `Finish the ${int(sum.notDone)} incomplete tasks first. Even if done late, the score moves from ${sum.score.toFixed(2)} to ${calcScore(sum.planned, sum.onTime, sum.late + sum.notDone).toFixed(2)}.`));
  if (sum.late > 0) actions.push(t(`Late kaam rokne ke liye roz subah us din ke planned tasks dekhein. Yeh ${int(sum.late)} late tasks time par hote to score ${calcScore(sum.planned, sum.onTime + sum.late, 0).toFixed(2)} hota.`, `Check the day's planned tasks every morning. If the ${int(sum.late)} late tasks had been on time, the score would be ${calcScore(sum.planned, sum.onTime + sum.late, 0).toFixed(2)}.`));
  if (heavy.length) actions.push(t(`Sabse pehle ${heavy.map((x) => x.label).join(", ")} ke saath pending list review karein.`, `Review the pending list with ${heavy.map((x) => x.label).join(", ")} first.`));
  else if (sum.notDone > 0) actions.push(t("Check karein ki kaam ho chuka ho par FMS ya checklist me entry baaki na ho.", "Check whether some work was done but not entered in the FMS or checklist."));
  if (!actions.length) actions.push(t("Isi tarah roz ke tasks usi din pure karke entry karte rahein.", "Keep finishing and entering each day's tasks on the same day."));

  /* ---- dashboard ---- */
  const peers = sel.doer ? byDoer(all.filter((r) => dated(r) && upper(r.dept) === upper(sel.dept || active.at(-1).dept) && (!start || r.date >= start) && r.date <= end)) : doers;
  const point = (x) => ({ x: x.label, v: x.score, s: x.score.toFixed(2), percent: x.percent, rating: x.rating, me: x.key === sel.doer || undefined });
  const trend = oneMonth ? days : months.slice(-24);
  const invalid = mine.filter((r) => !dated(r) && r.planned > 0).length;
  const dept = sel.doer ? [...new Set(active.map((r) => upper(r.dept)))].filter((d) => d !== upper(who)).join(", ") : "";
  const text = t(
    `${who}${dept ? ` (${dept})` : ""} ka total score ${sum.score.toFixed(2)} hai, yaani ${sum.percent.toFixed(1)}%: ${sum.rating}.\nTotal tasks ${int(sum.planned)}: on-time ${int(sum.onTime)}, late ${int(sum.late)}, pending ${int(sum.pending)}.\nPeriod: ${period}.`,
    `${who}${dept ? ` (${dept})` : ""}: total score ${sum.score.toFixed(2)}, which is ${sum.percent.toFixed(1)}%: ${sum.rating}.\nTotal tasks ${int(sum.planned)}: on time ${int(sum.onTime)}, late ${int(sum.late)}, pending ${int(sum.pending)}.\nPeriod: ${period}.`);
  return {
    ...base, text, table: tableOf(BY[by][0], BY[by][1](rows)), good, bad, unknown, actions, issues: dataIssues(rows, invalid, t),
    trend: { title: oneMonth ? t("Roz ka score", "Daily score") : (months.length > 24 ? t("Mahine ka score (pichhle 24)", "Monthly score (last 24)") : t("Mahine ka score", "Monthly score")), points: trend.map(point) },
    ranking: { title: sel.doer ? t("Department me ranking", "Ranking in the department") : t("Doer ranking", "Doer ranking"), points: peers.map(point) },
  };
}

function optionsOf(all, dept, now) {
  const years = new Set(), depts = new Set(), doers = new Set();
  for (const r of all) {
    if (r.dept) depts.add(upper(r.dept));
    if (!dept || upper(r.dept) === upper(dept)) doers.add(r.name);
    if (r.planned > 0 && r.date <= now) years.add(r.date.getFullYear());
  }
  return { years: [...years].sort((a, b) => b - a), depts: [...depts].sort(), doers: [...doers].sort((a, b) => a.localeCompare(b)) };
}

// Two or more doers, departments or periods side by side.
export function buildComparison(all, sels, now, lang = "en") {
  const t = (hing, en) => (lang === "en" ? en : hing);
  const reps = sels.map((s) => ({ label: s.label, r: buildReport(all, s, now, lang) }));
  const scored = reps.filter((x) => !x.r.empty);
  const list = reps.map(({ label, r }) => ({ label, ...r.total }));
  const samePeriod = new Set(reps.map((x) => x.r.period)).size === 1;
  const out = { type: "compare", lang, period: samePeriod ? reps[0].r.period : reps.map((x) => x.r.period).join(" vs "), table: tableOf(t("Kiska", "Name"), list), items: list.filter((x) => x.score != null).map((x) => ({ x: x.label, v: x.score, s: x.score.toFixed(2), percent: x.percent, rating: x.rating })) };
  if (scored.length < 2) return { ...out, text: reps.map((x) => x.r.text).join("\n\n"), empty: true };
  const order = scored.map(({ label, r }) => ({ label, ...r.total })).sort((a, b) => b.score - a.score), a = order[0], b = order.at(-1), gap = a.score - b.score;
  const line = (x) => `${x.label}: ${x.score.toFixed(2)} (${x.percent.toFixed(1)}%, ${x.rating})`;
  const text = `${gap < 0.005 ? t("Score barabar hai.", "The scores are equal.") : t(`${a.label} ka score ${gap.toFixed(2)} points behtar hai.`, `${a.label} is better by ${gap.toFixed(2)} points.`)}\n${order.map((x) => `- ${line(x)}`).join("\n")}`;
  const why = (x) => t(`${x.label}: ${int(x.planned)} me se ${int(x.notDone)} pure nahi hue (${x.lostPending.toFixed(1)} points kate), ${int(x.late)} late (${x.lostLate.toFixed(1)} points kate).`, `${x.label}: ${int(x.notDone)} of ${int(x.planned)} not completed (${x.lostPending.toFixed(1)} points lost), ${int(x.late)} late (${x.lostLate.toFixed(1)} points lost).`);
  const main = b.lostPending - a.lostPending >= b.lostLate - a.lostLate;
  const bad = order.map(why);
  if (gap >= 0.005) bad.push(t(`Farak ki badi wajah: ${main ? "adhure tasks" : "late tasks"}.`, `The main reason for the gap: ${main ? "incomplete tasks" : "late tasks"}.`));
  const issues = reps.flatMap(({ label, r }) => (r.issues || []).map((i) => `${label}: ${i}`));
  const good = order.map((x) => t(`${x.label}: ${int(x.planned)} me se ${int(x.onTime)} tasks time par hue (${((x.onTime / x.planned) * 100).toFixed(1)}%).`, `${x.label}: ${int(x.onTime)} of ${int(x.planned)} tasks on time (${((x.onTime / x.planned) * 100).toFixed(1)}%).`));
  const actions = scored.find((x) => x.label === b.label).r.actions?.slice(0, 2).map((x) => `${b.label}: ${x}`);
  return { ...out, text, good, bad, actions, unknown: scored[0].r.unknown, issues };
}

/* ---------- understanding the question ---------- */
const set = (s) => new Set(s.split(" "));
const FILL = set("the a an is are was were of for in on to me my please show tell give what whats what's how did do does has have with it its and by total overall full complete detail details " +
  "kitna kitne kitni nikla wala wale wali ka ki ke ko kya hai hain ho tha the thi me mein se batao bataiye bata do dikhao dikhaiye mujhe kaisa kaise kaisi raha rahi aaya aayi aya hua hui abhi tak poora pura liye kare karo karna karein chahiye doer doers employee employees sab sabhi all everyone company overall");
const SCORE = set("score scores scoring performance perform performing report dashboard result analysis analyse analyze");
const WHY = set("why kyu kyun kyon kyo reason reasons wajah karan improve improvement sudhar sudhaar");
const JUDGE = set("achha accha acha good bad kharab low high kam zyada jyada so itna itni poor weak");
const DEPT = set("department departments dept depts vibhag");
const VERSUS = set("vs versus compare comparison comparision tulna");
const LONG = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const monthOf = (w) => { const i = LONG.findIndex((m) => w === m || w === m.slice(0, 3) || (w === "sept" && m === "september")); return i + 1; };
const WISE = [["month", /^(month|mahina|mahine)$/, /^(monthwise|monthly)$/], ["year", /^(year|saal)$/, /^(yearwise|yearly)$/], ["doer", /^(doer|employee|person)$/, /^(doerwise|employeewise)$/], ["department", /^(department|dept)$/, /^(departmentwise|deptwise)$/]];

// -> [sel] or several sels to compare, or null when the question is about something else
export function parseReport(question, rows, now) {
  const q = question.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'\s]+/gu, " ").replace(/\s+/g, " ").trim();
  let words = q.split(" ");
  if (!words[0] || words.length > 20) return null;
  let by = "", asks = false, why = false, judge = false, versus = false, dept = false;
  const periods = [], names = [[]], years = [], months = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i], next = words[i + 1];
    if (/^(aaj|kal|today|yesterday|week|hafta|hafte)$/.test(w)) return null; // days and weeks are answered elsewhere; "kal" is not Kalpesh
    const wise = WISE.find(([, a, b]) => (a.test(w) && /^(wise|war|vise)$/.test(next || "")) || b.test(w));
    if (wise) { if (by) return null; by = wise[0]; asks = true; if (wise[1].test(w)) i++; continue; }
    const rel = /^(this|is|current)$/.test(w) ? 0 : /^(last|pichle|pichla|pichhle|pichhla|previous)$/.test(w) ? 1 : -1;
    if (rel >= 0 && /^(month|mahine|mahina)$/.test(next || "")) { const d = day(now.getFullYear(), now.getMonth() - rel, 1); periods.push({ year: d.getFullYear(), month: d.getMonth() + 1 }); i++; continue; }
    if (rel >= 0 && /^(year|saal)$/.test(next || "")) { periods.push({ year: now.getFullYear() - rel }); i++; continue; }
    if (monthOf(w)) months.push({ month: monthOf(w), at: i });
    else if (/^20\d\d$/.test(w)) years.push(+w);
    else if (VERSUS.has(w)) { versus = true; names.push([]); }
    else if (/^(aur|and)$/.test(w)) names.push([]);
    else if (SCORE.has(w)) asks = true;
    else if (WHY.has(w)) { why = true; asks = true; }
    else if (JUDGE.has(w)) judge = true;
    else if (DEPT.has(w)) dept = true;
    else if (!FILL.has(w)) names.at(-1).push(w);
  }
  if ((!asks && !versus) || (judge && !why)) return null; // "sabse kam score" is a ranking, answered elsewhere
  if (years.length > 1 && years.length !== months.length) { if (months.length) return null; years.forEach((year) => periods.push({ year })); }
  else if (months.length) months.forEach((m, i) => periods.push({ month: m.month, ...(years.length ? { year: years[i] ?? years[0] } : {}) }));
  else if (years.length) periods.push({ year: years[0] });

  const people = [...new Set(rows.map((r) => r.name))], depts = [...new Set(rows.map((r) => upper(r.dept)))].filter(Boolean);
  const norm = (s) => s.toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const one = (list) => find(list.join(" ")) || (list.length === 1 && list[0].length > 3 && find(soundsLike(list[0], people) || "")) || null; // "Roshni" finds Roshani
  const find = (s) => {
    if (s.length < 2) return null;
    const d = depts.find((x) => norm(x) === s), p = matchName(s, people).hit;
    if (d && (dept || !p || norm(p) !== s)) return { dept: d, label: d };
    if (p) return { doer: p, label: p };
    const part = depts.filter((x) => norm(x).startsWith(`${s} `));
    return part.length === 1 ? { dept: part[0], label: part[0] } : null;
  };
  const items = [];
  for (const g of names.filter((x) => x.length)) {
    const hit = one(g), each = hit ? null : g.length > 1 ? g.map((w) => one([w])) : null;
    if (hit) items.push(hit); else if (each?.every(Boolean)) items.push(...each); else return null;
  }
  if (items.length > 5 || periods.length > 5 || (items.length > 1 && periods.length > 1)) return null;
  if (!items.length && dept && !by) { if (periods.length > 1) return null; by = "department"; }
  if (/\b(improve|improvement|sudhar|sudhaar)\b/.test(q) && !items.length) return null; // general tips
  for (const p of periods) p.year ||= p.month > now.getMonth() + 1 ? now.getFullYear() - 1 : now.getFullYear();
  const label = (p) => (p.month ? monthName(`${p.year}-${String(p.month).padStart(2, "0")}`) : String(p.year));
  if (items.length > 1) return items.map((x) => ({ ...x, ...(periods[0] || {}) }));
  if (periods.length > 1) return periods.map((p) => ({ ...(items[0] || {}), ...p, label: label(p) }));
  if (versus) return null;
  return [{ ...(items[0] || {}), ...(periods[0] || {}), by }];
}

const HING = /\b(ka|ki|ke|kya|hai|hain|kyu|kyun|kyon|kyo|batao|bataiye|dikhao|kaisa|kaise|raha|mahine|mahina|pichle|pichla|pichhle|saal|wajah|mein|me|kharab|achha|accha|acha|sudhar|aur|hua|aaya)\b/i;
export const reportLang = (q) => (HING.test(q) ? "hing" : "en");

export function answerReport(question, rows, today, screen = {}, now = today) {
  const sels = parseReport(question, rows, today);
  if (!sels) return null;
  const withScreen = sels.map((s) => ({
    ...s,
    ...(!s.year && !s.month ? { start: screen.start, end: screen.end } : {}),
    ...(!s.doer && !s.dept && screen.dept?.length === 1 ? { dept: screen.dept[0] } : {}),
  }));
  const lang = reportLang(question);
  return sels.length > 1 ? buildComparison(rows, withScreen, now, lang) : buildReport(rows, withScreen[0], now, lang);
}

// Filters picked in the chat dashboard. Unknown names or dates are ignored, never guessed.
export function cleanSelection(b, rows) {
  const o = b && typeof b === "object" ? b : {}, y = Number(o.year), m = Number(o.month);
  const dept = rows.find((r) => upper(r.dept) === upper(o.dept) && r.dept)?.dept, doer = rows.find((r) => r.name === o.doer && (!dept || upper(r.dept) === upper(dept)))?.name;
  return { doer, dept, year: Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : null, month: Number.isInteger(m) && m >= 1 && m <= 12 ? m : null, start: parseDMY(o.start), end: parseDMY(o.end), by: Object.hasOwn(BY, String(o.by)) ? o.by : "" };
}

export const reportDefinition = {
  type: "function", name: "getPerformanceReport",
  description: "Full performance report of a doer, a department or everyone: score, rating, reasons for the good and bad parts, and actions. Use it for how someone performed and why a score is high or low. The table and dashboard are shown to the user automatically.",
  parameters: { type: "object", properties: {
    employee: { type: "string", description: "Doer name in English letters" }, department: { type: "string", description: "Department name in English letters" },
    month: { type: "integer", description: "1 to 12" }, year: { type: "integer" }, by: { type: "string", enum: Object.keys(BY), description: "How to split the table" },
  }, required: [] },
};
// -> { result for Gemini, report for the screen }
export function runReportFunction(rows, args, now, screen = {}) {
  const a = args && typeof args === "object" ? args : {}, sel = { ...cleanSelection({ year: a.year, month: a.month }, rows), by: a.by };
  for (const [arg, key, names, kind] of [["department", "dept", [...new Set(rows.map((r) => upper(r.dept)))].filter(Boolean), "department"], ["employee", "doer", [...new Set(rows.map((r) => r.name))], "employee"]]) {
    if (!a[arg]) continue;
    const m = matchName(a[arg], names);
    if (!m.hit) return { result: m.choices ? { needChoice: kind, asked: a[arg], choices: m.choices } : { notFound: kind, asked: a[arg], suggestions: m.suggestions } };
    sel[key] = m.hit;
  }
  if (!sel.year && !sel.month) Object.assign(sel, { start: screen.start, end: screen.end });
  const r = buildReport(rows, sel, now, "en");
  return { report: r, result: r.empty ? { noData: true, message: r.text, meta: reportMeta(r) } : { summary: r.text, goodReasons: r.good, badReasons: r.bad, notAvailable: r.unknown, actions: r.actions, dataProblems: r.issues, meta: reportMeta(r) } };
}
export const reportMeta = (r) => ({ source: "Scoring data", period: r.period, filters: [r.sel?.doer && `Doer: ${r.sel.doer}`, r.sel?.dept && `Department: ${r.sel.dept}`].filter(Boolean).join(" | ") || "none" });
