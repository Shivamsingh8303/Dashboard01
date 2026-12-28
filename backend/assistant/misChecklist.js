// Pending tasks and score of the MIS Ultimate Checklist, read live from its Google Sheet (read-only).
// Every number and reason is counted here from the rows. Nothing is guessed.
// The chat is open to guests: emails are never kept, and remarks are shown only as a kind of reason (leave, holiday, ...),
// because people also write private things there.
import { google } from "googleapis";
import { googleAuth } from "../sheetSync.js";
import { fmtDate, MONTHS } from "../kpi.js";
import { config } from "./config.js";
import { soundsLike } from "./hindi.js";
import { matchName } from "./functions.js";
import { reportLang } from "./report.js";

const SPREADSHEET_ID = "1ZbafSWIBOVcoibjnmcZtnlp4DDC8pV2DNxqESOFQjGM";
const RANGES = ["'For PC'!A1:G", "'Master'!A1:J"];
// column: header that must be there. A moved column stops the answer instead of giving a wrong one.
const PC_HEAD = { 0: "name", 3: "task id", 5: "task", 6: "planned" };
const MASTER_HEAD = { 3: "task id", 5: "task", 6: "plan", 7: "actual", 9: "remark" }; // the name column has no header

const DAY = 864e5;
const int = (n) => Math.round(n).toLocaleString("en-IN");
const pct = (n) => (n == null ? "-" : `${n.toFixed(2)}%`);
const same = (s) => String(s ?? "").trim().toLowerCase();
const clean = (v) => String(v ?? "").replace(/\S+@\S+|https?:\/\/\S+/g, " ").replace(/\+?\d[\d -]{7,}\d/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
const dayOf = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
const dateOf = (n) => { const d = new Date(n * DAY); return fmtDate(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); };
const ymOf = (n) => { const d = new Date(n * DAY); return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1; };
const ymName = (ym) => `${MONTHS[(ym % 100) - 1]} ${Math.floor(ym / 100)}`;
function parseDay(v) { // "28/12/2026", with or without a time -> day number
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/.exec(String(v ?? ""));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3], m[2] - 1, +m[1]));
  return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[1] ? d.getTime() / DAY : null;
}

export function reasonKind(remark) {
  const s = same(remark).replace(/\S+@\S+/g, " ").trim(); // most remarks are only an email address
  if (!/\p{L}/u.test(s)) return "";
  if (/holiday|diwali|holi\b|weekly off|week off|(company|mill)\s*(leave|stop|band)/.test(s)) return "holiday";
  if (/leave|chhutti|chutti/.test(s)) return "leave";
  return /break\s*down/.test(s) ? "breakdown" : "other";
}

export function parseMis([pc, master]) {
  for (const [tab, values, heads] of [["For PC", pc, PC_HEAD], ["Master", master, MASTER_HEAD]]) {
    for (const [i, title] of Object.entries(heads)) if (same(values?.[0]?.[i]) !== title) throw new Error(`MIS checklist, ${tab} tab: column ${+i + 1} is no longer "${title}"`);
  }
  const names = new Map(); // "ANKIT" and "Ankit " are one person
  const nameOf = (v) => { const k = same(v); if (!names.has(k)) names.set(k, String(v ?? "").trim() || "No name"); return names.get(k); };
  const key = (r) => `${same(r[0])}|${same(r[3])}|${parseDay(r[6])}`;
  const rows = [], kinds = new Map();
  for (const r of master.slice(1)) {
    const plan = parseDay(r[6]);
    if (plan == null) continue;
    const kind = reasonKind(r[9]), actual = String(r[7] ?? "").trim();
    if (kind) kinds.set(key(r), kind);
    rows.push({ name: nameOf(r[0]), task: clean(r[5]) || "No task name", plan, done: actual !== "", actual: parseDay(actual), kind });
  }
  const open = []; let undated = 0;
  for (const r of pc.slice(1)) {
    if (!r.some((c) => String(c ?? "").trim())) continue;
    const plan = parseDay(r[6]);
    if (plan == null) undated++; else open.push({ name: nameOf(r[0]), task: clean(r[5]) || "No task name", plan, kind: kinds.get(key(r)) || "" });
  }
  if (!rows.length) throw new Error("The Master tab of the MIS checklist has no tasks");
  return { rows, open, undated, doers: [...new Set([...rows, ...open].map((r) => r.name))].sort((a, b) => a.localeCompare(b)) };
}

async function readSheet() {
  const sheets = google.sheets({ version: "v4", auth: googleAuth() });
  const res = await sheets.spreadsheets.values.batchGet({ spreadsheetId: SPREADSHEET_ID, ranges: RANGES }, { timeout: 20_000 });
  return res.data.valueRanges.map((r) => r.values || []);
}

// One read serves everyone for a minute. If Google fails, the last good copy is used and its time is shown.
export function createMisStore(read = readSheet) {
  let cache = null, running = null;
  return async function get() {
    if (cache && Date.now() - Date.parse(cache.readAt) < config.misCacheMs) return cache;
    running ||= read().then((v) => { cache = { ...parseMis(v), readAt: new Date().toISOString() }; }).finally(() => { running = null; });
    try { await running; } catch (e) {
      console.error("[mis checklist]", e.message);
      if (!cache) throw e;
    }
    return cache;
  };
}

/* ---------- counting ---------- */
const onTime = (r) => r.done && r.actual != null && r.actual <= r.plan;
export function misScore(rows) {
  const planned = rows.length, done = rows.filter((r) => r.done).length, time = rows.filter(onTime).length;
  return { planned, done, onTime: time, late: done - time, notDone: planned - done,
    notDonePct: planned ? ((done - planned) / planned) * 100 : null, notOnTimePct: done ? ((time - done) / done) * 100 : null };
}
const group = (rows, keyOf) => { const m = new Map(); for (const r of rows) { const k = keyOf(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m]; };
const byTask = (rows) => group(rows, (r) => same(r.task)).map(([, l]) => ({ label: l[0].task, list: l }));
const oldest = (l) => l.reduce((m, r) => Math.min(m, r.plan), Infinity);
export const tone = (v) => (v == null ? "none" : v >= 0 ? "green" : v >= -10 ? "yellow" : "red");
const BYS = ["doer", "month", "year", "task"];

function reasonLine(rows, t) {
  const n = { leave: 0, holiday: 0, breakdown: 0, other: 0, "": 0 };
  for (const r of rows) n[r.kind]++;
  const parts = [[n.leave, t("leave", "leave")], [n.holiday, t("holiday ya mill band", "holiday or mill closed")], [n.breakdown, "breakdown"], [n.other, t("aur wajah, sheet ke Remark me dekhein", "another reason, see Remark in the sheet")]].filter(([c]) => c).map(([c, w]) => `${w} (${int(c)})`);
  if (!parts.length) return t("Wajah sheet mein likhi nahi hai.", "The reason is not written in the sheet.");
  return t(`Remark me likhi wajah: ${parts.join(", ")}.`, `Reasons in Remark: ${parts.join(", ")}.`) + (n[""] ? t(` Baaki ${int(n[""])} task ki wajah sheet mein likhi nahi hai.`, ` For the other ${int(n[""])} tasks no reason is written in the sheet.`) : "");
}

/** sel: { view: "pending"|"score", doer, year, month, by, best }. today is a Date (IST). */
export function buildMisReport(data, sel, today, lang = "en") {
  const t = (hing, en) => (lang === "en" ? en : hing), now = dayOf(today), thisYm = ymOf(now);
  const view = sel.view === "score" ? "score" : "pending", { doer } = sel;
  const month = sel.month || null, year = sel.year || (month ? Math.floor(thisYm / 100) - (month > thisYm % 100 ? 1 : 0) : null);
  const inPeriod = (r) => { const ym = ymOf(r.plan); return (!year || Math.floor(ym / 100) === year) && (!month || ym % 100 === month); };
  const mine = (r) => !doer || r.name === doer;
  const past = data.rows.filter((r) => mine(r) && r.plan <= now), rows = past.filter(inPeriod);
  const pend = data.open.filter((r) => mine(r) && r.plan <= now && inPeriod(r));
  const late = pend.filter((r) => r.plan < now), dueToday = pend.length - late.length, s = misScore(rows);
  const period = month ? ymName(year * 100 + month) : year ? String(year) : t("Sabhi dates (aaj tak)", "All dates up to today");
  const who = doer || t("Sabhi doers", "All doers");
  const several = new Set((view === "score" ? rows : pend).map((r) => ymOf(r.plan))).size > 1;
  let by = BYS.includes(sel.by) ? sel.by : "";
  if ((by === "month" && !several) || (by === "doer" && doer)) by = "";
  by ||= doer ? (view === "score" && several ? "month" : "task") : "doer";

  /* ---- table ---- */
  const time = by === "month" || by === "year";
  const [H_TASK, H_OLD, H_DUE] = [t("Task", "Task"), t("Sabse purani date", "Oldest date"), t("Aaj due", "Due today")];
  const split = (list) => (by === "task" ? byTask(list) : group(list, (r) => (time ? `${by === "month" ? ymOf(r.plan) : Math.floor(ymOf(r.plan) / 100)}|` : "") + r.name)
    .map(([k, l]) => ({ label: l[0].name, at: time ? +k.split("|")[0] : 0, list: l })));
  const first = time ? [by === "month" ? "Month" : "Year", "Doer"] : [by === "task" ? H_TASK : "Doer"];
  const lead = (g) => (time ? [by === "month" ? ymName(g.at) : String(g.at), g.label] : [g.label]);
  const worst = (x) => x.notDonePct + (x.notOnTimePct ?? (x.done ? 0 : -100)); // both percentages together
  const pendRow = (g) => ({ ...g, over: g.list.filter((r) => r.plan < now).length });
  const scoreRow = (g) => ({ ...g, ...misScore(g.list) });
  const pendSort = (a, b) => b.over - a.over || b.list.length - a.list.length, scoreSort = (a, b) => (sel.best ? -1 : 1) * (worst(a) - worst(b)) || b.planned - a.planned;
  let table;
  if (view === "pending") {
    const list = split(pend).map(pendRow).sort((a, b) => b.at - a.at || pendSort(a, b));
    table = { columns: [...first, "Pending", "Overdue", H_DUE, H_OLD], rows: list.map((g) => [...lead(g), int(g.list.length), int(g.over), int(g.list.length - g.over), dateOf(oldest(g.list))]) };
  } else {
    const list = split(rows).map(scoreRow).sort((a, b) => b.at - a.at || scoreSort(a, b));
    table = { columns: [...first, "% not done", "% not on time", "Planned", "Done", "On time", "Late", "Not done"], rows: list.map((g) => [...lead(g), pct(g.notDonePct), pct(g.notOnTimePct), int(g.planned), int(g.done), int(g.onTime), int(g.late), int(g.notDone)]) };
  }

  /* ---- reasons ---- */
  const good = [], bad = [], actions = [], issues = [];
  const doersLate = group(late, (r) => r.name).map(([name, list]) => ({ name, list })).sort((a, b) => b.list.length - a.list.length);
  const doersScore = group(rows, (r) => r.name).map(([name, list]) => ({ name, ...misScore(list) })).sort((a, b) => worst(a) - worst(b));
  const topTasks = (list, n) => byTask(list).sort((a, b) => b.list.length - a.list.length).slice(0, n);
  if (view === "pending") {
    const recent = group(past.filter((r) => ymOf(r.plan) === thisYm), (r) => r.name), clear = recent.filter(([n]) => !doersLate.some((d) => d.name === n)).map(([n]) => n);
    if (!late.length) good.push(t("Koi task overdue nahi hai.", "No task is overdue."));
    else if (!doer && clear.length) good.push(t(`Is mahine kaam wale in doers ka koi overdue nahi: ${clear.join(", ")}.`, `Doers with work this month and nothing overdue: ${clear.join(", ")}.`));
    for (const d of doersLate.slice(0, 3)) {
      const [top] = topTasks(d.list, 1), old = oldest(d.list);
      bad.push(t(`${d.name}: ${int(d.list.length)} overdue. Sabse zyada baar baaki "${top.label}" (${int(top.list.length)} baar). Sabse purana ${dateOf(old)} ka, ${int(now - old)} din se. `, `${d.name}: ${int(d.list.length)} overdue. Most often open: "${top.label}" (${int(top.list.length)} times). The oldest is from ${dateOf(old)}, ${int(now - old)} days ago. `) + reasonLine(d.list, t));
    }
    if (late.length) actions.push(t(`Pehle ${doersLate.slice(0, 3).map((d) => d.name).join(", ")} ke purane task pure karein. Kaam ho chuka ho to sheet me Done karein.`, `Clear the old tasks of ${doersLate.slice(0, 3).map((d) => d.name).join(", ")} first. If the work is finished, mark it Done in the sheet.`));
  } else {
    for (const g of topTasks(rows.filter(onTime), 3)) good.push(t(`"${g.label}": ${int(g.list.length)} baar time par hua.`, `"${g.label}": done on time ${int(g.list.length)} times.`));
    if (!doer && doersScore.length > 1) { const b = doersScore.at(-1); good.push(t(`Sabse achha ${b.name}: not done ${pct(b.notDonePct)}, not on time ${pct(b.notOnTimePct)}.`, `Best: ${b.name}, not done ${pct(b.notDonePct)}, not on time ${pct(b.notOnTimePct)}.`)); }
    const missed = rows.filter((r) => !r.done), slow = rows.filter((r) => r.done && !onTime(r));
    for (const g of topTasks(missed, 2)) bad.push(t(`"${g.label}": ${int(g.list.length)} baar pura nahi hua, sabse purana ${dateOf(oldest(g.list))} ka.`, `"${g.label}": not done ${int(g.list.length)} times, the oldest from ${dateOf(oldest(g.list))}.`));
    for (const g of topTasks(slow, 2)) {
      const d = g.list.filter((r) => r.actual != null).map((r) => r.actual - r.plan), max = Math.max(0, ...d), avg = d.length ? d.reduce((a, b) => a + b, 0) / d.length : 0;
      bad.push(t(`"${g.label}": ${int(g.list.length)} baar late, ausat ${avg.toFixed(1)} din, sabse zyada ${int(max)} din. Sabse purana ${dateOf(oldest(g.list))} ka.`, `"${g.label}": late ${int(g.list.length)} times, by ${avg.toFixed(1)} days on average and ${int(max)} at most. The oldest is from ${dateOf(oldest(g.list))}.`));
    }
    if (missed.length + slow.length) bad.push(reasonLine([...missed, ...slow], t));
    if (missed.length) actions.push(t(`${int(missed.length)} adhure task pure karein: % not done 0 ho jayega.`, `Finish the ${int(missed.length)} open tasks: % not done becomes 0.`));
    if (slow.length) actions.push(t("Task usi din Done karein, tabhi on time gina jata hai.", "Mark each task Done on its planned day; only then does it count as on time."));
    const openToday = missed.filter((r) => r.plan === now).length;
    if (openToday) issues.push(t(`${int(openToday)} task aaj ke hain aur abhi khule hain. Score me abhi not done gine gaye hain.`, `${int(openToday)} tasks are due today and still open. They count as not done for now.`));
    const odd = slow.filter((r) => r.actual == null).length;
    if (odd) issues.push(t(`${int(odd)} task ki Actual date galat likhi hai, unhe late gina gaya hai.`, `${int(odd)} tasks have an unreadable Actual date and were counted as late.`));
  }
  if (data.undated) issues.push(t(`For PC tab me ${int(data.undated)} rows me Planned date khaali ya galat hai. Yeh total me nahi hain, sheet check karein.`, `${int(data.undated)} rows in the For PC tab have a blank or wrong Planned date. They are not in the total; please check the sheet.`));

  /* ---- dashboard ---- */
  const upto = month ? year * 100 + month : Infinity;
  const months = group(past.filter((r) => (month ? ymOf(r.plan) <= upto : !year || Math.floor(ymOf(r.plan) / 100) === year)), (r) => ymOf(r.plan)).sort((a, b) => a[0] - b[0]).slice(-12).map(([k, l]) => [ymName(k), misScore(l)]);
  const line = (key) => months.filter(([, m]) => m[key] != null).map(([x, m]) => ({ x, v: +m[key].toFixed(2), s: pct(m[key]) }));
  const dashboard = {
    cards: [
      { label: t("Total pending", "Total pending"), value: int(pend.length) }, { label: "Overdue", value: int(late.length) }, { label: H_DUE, value: int(dueToday) },
      { label: "% not done", value: pct(s.notDonePct), tone: tone(s.notDonePct) }, { label: "% not on time", value: pct(s.notOnTimePct), tone: tone(s.notOnTimePct) },
    ],
    overdue: { type: "bar", title: t("Doer-wise overdue", "Overdue by doer"), metric: "Overdue", points: doersLate.map((d) => ({ x: d.name, v: d.list.length, s: int(d.list.length) })) },
    trends: [["notDonePct", "% not done"], ["notOnTimePct", "% not on time"]].map(([k, metric]) => ({ type: "line", title: t(`${metric}, mahine ke hisab se`, `${metric} by month`), metric, points: line(k) })),
    oldest: { title: t("Sabse purane pending task", "Oldest pending tasks"), columns: ["Planned", t("Kitne din se", "Days overdue"), "Doer", H_TASK], rows: [...late].sort((a, b) => a.plan - b.plan).slice(0, 15).map((r) => [dateOf(r.plan), int(now - r.plan), r.name, r.task]) },
  };

  /* ---- the total, first ---- */
  let text;
  if (view === "pending") {
    text = pend.length
      ? t(`${doer ? `${doer} ke MIS checklist me` : "MIS checklist me"} total ${int(pend.length)} task pending hain: ${int(late.length)} overdue aur ${int(dueToday)} aaj due.`, `MIS checklist${doer ? `, ${doer}` : ""}: ${int(pend.length)} tasks pending, ${int(late.length)} overdue and ${int(dueToday)} due today.`)
      : t(`MIS checklist me ${doer || "kisi"} ka koi task pending nahi hai.`, `MIS checklist: ${doer || "nobody"} has ${doer ? "no " : ""}pending tasks.`);
    if (!doer && doersLate.length) text += t(`\nSabse zyada overdue: ${doersLate[0].name} (${int(doersLate[0].list.length)}).`, `\nMost overdue: ${doersLate[0].name} (${int(doersLate[0].list.length)}).`);
  } else if (!s.planned) text = t(`MIS checklist: ${who}, is period mein koi task nahi.`, `MIS checklist: ${who} had no tasks in this period.`);
  else {
    text = t(`MIS checklist score, ${who}: % not done ${pct(s.notDonePct)}, % not on time ${s.done ? pct(s.notOnTimePct) : "nahi nikla, koi task pura nahi hua"}. 0 sabse achha hai.`, `MIS checklist score, ${who}: % not done ${pct(s.notDonePct)}, % not on time ${s.done ? pct(s.notOnTimePct) : "not available, no task was done"}. 0 is best.`)
      + t(`\nPlanned ${int(s.planned)}, done ${int(s.done)}, on time ${int(s.onTime)}, late ${int(s.late)}, not done ${int(s.notDone)}.`, `\nPlanned ${int(s.planned)}, done ${int(s.done)}, on time ${int(s.onTime)}, late ${int(s.late)}, not done ${int(s.notDone)}.`);
    if (!doer && doersScore.length > 1) text += t(`\nSabse kharab ${doersScore[0].name}, sabse achha ${doersScore.at(-1).name} (dono % milakar).`, `\nWorst: ${doersScore[0].name}. Best: ${doersScore.at(-1).name} (both % together).`);
  }
  text += `\nPeriod: ${period}.`;

  return {
    type: "checklist", view, lang, who, period, text, readAt: data.readAt, total: { pending: pend.length, overdue: late.length, dueToday, ...s },
    table: table.rows.length ? table : null, good, bad, actions, issues, dashboard,
    sel: { type: "checklist", view, by: sel.by || "", doer: doer || "", year: year || "", month: month || "" },
    options: { years: [...new Set(data.rows.filter((r) => r.plan <= now).map((r) => Math.floor(ymOf(r.plan) / 100)))].sort((a, b) => b - a), doers: data.doers },
  };
}

export function misMeta(r) {
  const time = new Date(r.readAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", hour: "numeric", minute: "2-digit" });
  return { source: "MIS Ultimate Checklist", period: r.period, filters: r.sel.doer ? `Doer: ${r.sel.doer}` : "none", note: `Read from the sheet on ${time}`, readAt: r.readAt };
}

/* ---------- understanding the question ---------- */
const set = (s) => new Set(s.split(" "));
const FILL = set("the a an is are was were of for in on to my me please show tell give what whats which who whose how many much did do does has have with it its and by total overall full complete list count number all everyone still there most more now today aaj abhi " +
  "ka ki ke ko kya hai hain ho tha thi the mein se batao bataiye bata dikhao dikhaiye mujhe raha rahi rahe hua hui hue huye tak kitna kitne kitni kul kiska kiski kiske kis kisne kaun kaunsa kaunse kaunsi konsa konse kon sabse zyada jyada aur sab sabhi saare poora pura pure wala wale wali jo liye doer doers employee employees person log logon ultimate v6 1 kaam work din ek apna");
const PENDING = set("pending overdue due baki baaki bacha bache adhura adhure incomplete");
const SCORE = set("score scores scoring performance perform report dashboard analysis result late delay delayed der done ontime time");
const WHY = set("why kyu kyun kyon kyo reason reasons wajah karan");
const BEST = set("best achha accha acha highest good"), WORST = set("worst kharab bekar lowest poor low kam weak");
const TASK = set("task tasks"), WHICH = set("which kaunsa kaunse kaunsi konsa konse");
const LONG = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const monthOf = (w) => LONG.findIndex((m) => w === m || w === m.slice(0, 3) || (w === "sept" && m === "september")) + 1;
const WISE = [["month", /^(month|mahina|mahine)$/, /^(monthwise|monthly)$/], ["year", /^(year|saal)$/, /^(yearwise|yearly)$/], ["doer", /^(doer|employee|person|name|naam)$/, /^(doerwise|employeewise)$/], ["task", /^task$/, /^taskwise$/]];

// Strict, like the other parsers: a word that is not understood gives null and another layer answers.
// -> { view, by, year, month, best, name } or null. "MIS checklist" must be named, so "MIS score" keeps its own answer.
export function parseMisQuestion(question, today) {
  const words = question.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ").trim().split(/\s+/);
  if (words.length > 22 || !words.includes("mis") || !words.some((w) => /^checklists?$/.test(w))) return null;
  const q = { view: "", by: "", year: null, month: null, best: false, name: "" }, names = [];
  let pending = false, score = false, why = false, judge = false, which = false, task = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i], next = words[i + 1] || "";
    if (w === "mis" || /^checklists?$/.test(w) || w === "me") continue;
    const wise = WISE.find(([, a, b]) => (a.test(w) && /^(wise|war|vise)$/.test(next)) || b.test(w));
    if (wise) { if (q.by) return null; q.by = wise[0]; if (wise[1].test(w)) i++; continue; }
    const rel = /^(this|is|current)$/.test(w) ? 0 : /^(last|pichle|pichla|pichhle|pichhla|previous)$/.test(w) ? 1 : -1;
    if (rel >= 0 && /^(month|mahine|mahina|year|saal)$/.test(next)) {
      if (q.year) return null;
      const d = /^(year|saal)$/.test(next) ? null : new Date(today.getFullYear(), today.getMonth() - rel, 1);
      q.year = d ? d.getFullYear() : today.getFullYear() - rel; if (d) q.month = d.getMonth() + 1;
      i++; continue;
    }
    if (w === "not" && /^(done|on)$/.test(next)) { score = true; continue; }
    if (monthOf(w)) { if (q.month) return null; q.month = monthOf(w); continue; }
    if (/^20\d\d$/.test(w)) { if (q.year) return null; q.year = +w; continue; }
    if (WHICH.has(w)) which = true;
    if (TASK.has(w)) task = true;
    else if (PENDING.has(w)) pending = true;
    else if (SCORE.has(w)) score = true;
    else if (WHY.has(w)) why = true;
    else if (BEST.has(w)) { q.best = true; judge = true; } else if (WORST.has(w)) judge = true;
    else if (!FILL.has(w)) names.push(w);
  }
  if (!pending && !score && !judge && !(q.by && (q.by !== "task" || task))) return null;
  if (why && !pending && !score && !judge) return null;
  q.view = pending ? "pending" : "score";
  if (which && task) q.by ||= "task";
  // A score needs a period: the one named, else this month (this year for a month-wise table).
  if (q.view === "score" && !q.year && !q.month && q.by !== "year") { q.year = today.getFullYear(); if (q.by !== "month") q.month = today.getMonth() + 1; }
  q.name = names.join(" ");
  return q;
}

function findDoer(name, doers) {
  if (!name) return {};
  if (name.length < 3) return { none: true };
  const m = matchName(name, doers);
  if (m.hit || m.choices) return m;
  const s = soundsLike(name, doers), hit = s && matchName(s, doers).hit;
  return hit ? { hit } : { none: true, suggestions: m.suggestions };
}

// -> a report, { text } when a name fits several doers, or null when the question is about something else
export async function misAnswer(question, getMis, today) {
  const q = parseMisQuestion(question, today);
  if (!q) return null;
  const data = await getMis(), lang = reportLang(question), d = findDoer(q.name, data.doers);
  if (d.none) return null;
  if (d.choices) return { text: lang === "en" ? `Which doer do you mean: ${d.choices.join(" or ")}?` : `Kaunsa doer: ${d.choices.join(" ya ")}?`, suggestions: d.choices.slice(0, 3).map((n) => `MIS checklist ${n} ${q.view}`) };
  return buildMisReport(data, { ...q, doer: d.hit }, today, lang);
}

// Filters picked in the chat dashboard. Unknown names or dates are ignored, never guessed.
export function cleanMisSelection(b, data) {
  const o = b && typeof b === "object" ? b : {}, y = Number(o.year), m = Number(o.month);
  return { view: o.view === "score" ? "score" : "pending", by: BYS.includes(o.by) ? o.by : "", doer: data.doers.find((n) => n === o.doer), year: Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : null, month: Number.isInteger(m) && m >= 1 && m <= 12 ? m : null };
}

export const misDefinition = {
  type: "function", name: "getMisChecklist",
  description: "Pending tasks or score of the MIS Ultimate Checklist, by doer, with reasons. Only for the MIS checklist, not for other checklists or the company score. The table and dashboard are shown to the user automatically.",
  parameters: { type: "object", properties: {
    view: { type: "string", enum: ["pending", "score"] }, doer: { type: "string", description: "Doer name in English letters" },
    month: { type: "integer", description: "1 to 12" }, year: { type: "integer" }, by: { type: "string", enum: BYS, description: "How to split the table" },
  }, required: ["view"] },
};
// -> { result for Gemini, report for the screen }
export async function runMisFunction(getMis, args, today) {
  const a = args && typeof args === "object" ? args : {};
  let data;
  try { data = await getMis(); } catch { return { result: { error: "The MIS checklist sheet could not be read right now." } }; }
  const d = findDoer(String(a.doer || "").trim(), data.doers);
  if (d.choices) return { result: { needChoice: "doer", asked: a.doer, choices: d.choices } };
  if (d.none) return { result: { notFound: "doer", asked: a.doer, suggestions: d.suggestions || [] } };
  const sel = { ...cleanMisSelection(a, data), doer: d.hit };
  if (sel.view === "score" && !sel.year && !sel.month && !sel.by) Object.assign(sel, { year: today.getFullYear(), month: today.getMonth() + 1 });
  const r = buildMisReport(data, sel, today, "en");
  return { report: r, result: { summary: r.text, table: r.table && { columns: r.table.columns, rows: r.table.rows.slice(0, config.maxRows) }, goodReasons: r.good, badReasons: r.bad, actions: r.actions, dataProblems: r.issues, meta: misMeta(r) } };
}
