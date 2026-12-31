// What the bell shows: mistakes in the scoring data, pending and late work, and good news.
// Everything is counted from the rows of the dashboard (all of them, not only the filtered ones). A notice is
// left out when there is nothing to say. -> [{ id, group, level, title, detail, people: [{ name, note }], day }]
// group: "data" | "work" | "good" | "info"; level: "error" | "warn" | "good" | "info"
import { MONTHS, scoreOf, calcScore } from "./kpi.js";

const n = (x) => Math.round(x * 100) / 100, say = (x) => n(x).toLocaleString("en-IN");
const many = (k, one, more = `${one}s`) => `${say(k)} ${k === 1 ? one : more}`;
const zero = () => ({ planned: 0, actual: 0, onTime: 0, late: 0, pending: 0 });
const add = (a, r) => { for (const k in zero()) a[k] += r[k]; return a; };
const dmy = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
const hasWork = (r) => r.planned || r.actual || r.onTime || r.late || r.pending;
const off = (a, b) => Math.abs(a - b) > 0.01;

export function buildNotices(rows, { now = new Date(), syncedAt } = {}) {
  const out = [], at = (back) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  const today = at(0), yesterday = at(1), month = new Date(now.getFullYear(), now.getMonth(), 1), before = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const monthName = MONTHS[month.getMonth()], lastName = MONTHS[before.getMonth()];
  const people = new Map();
  for (const r of rows) {
    let p = people.get(r.name);
    if (!p) people.set(r.name, (p = { name: r.name, depts: new Set(), active: r.active, link: "", days: new Map(), noDate: 0, noDatePlanned: 0, twice: 0, same: 0, minus: 0, minusSum: 0, notPlanned: 0, notDone: 0, wrong: 0, wrongMonth: 0, wrongYear: 0, early: 0, latest: {}, ever: 0, all: zero(), month: zero(), before: zero(), today: zero(), yesterday: zero(), old: 0, last: null }));
    if (/^https?:/i.test(r.link)) p.link = r.link;
    p.depts.add(r.dept.toUpperCase()); p.active = r.active; p.ever += r.planned;
    const d = r.date, t = d instanceof Date ? d.getTime() : NaN;
    const mark = (key) => { p[key]++; if (!isNaN(t) && !(p.latest[key] > d)) p.latest[key] = d; }; // counts, and keeps the last date to look for
    if (r.pending < 0) { mark("minus"); p.minusSum += r.pending; }
    else if (off(r.planned, r.actual + r.pending)) mark("notPlanned");
    if (off(r.actual, r.onTime + r.late)) mark("notDone");
    if (r.planned && Math.abs(calcScore(r.planned, r.onTime, r.late) - r.score) > 0.6) mark("wrong");
    if (isNaN(t)) { if (hasWork(r)) { p.noDate++; p.noDatePlanned += r.planned; } continue; }
    if (d.getFullYear() < 2015 || d.getFullYear() > now.getFullYear() + 5) { p.wrongYear++; continue; }
    const m = /^(\d{1,2})\/(\d{4})$/.exec(r.monthYear);
    if (m && (+m[1] !== d.getMonth() + 1 || +m[2] !== d.getFullYear())) mark("wrongMonth");
    const old = p.days.get(t), work = hasWork(r) ? `${r.planned}|${r.actual}|${r.late}|${r.onTime}` : "";
    if (old && work) mark(old === work ? "same" : "twice"); // a second row without work does no harm
    if (work || old === undefined) p.days.set(t, work);
    if (!p.last || d > p.last) p.last = d;
    if (d > today) { if (r.actual > 0) p.early += r.actual; continue; }
    if (t === today.getTime()) { add(p.today, r); continue; } // today's work may still be done: not late, not pending yet
    add(p.all, r);
    if (d >= month) add(p.month, r); else { p.old += Math.max(0, r.pending); if (d >= before) add(p.before, r); }
    if (t === yesterday.getTime()) add(p.yesterday, r);
  }
  const all = [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
  // One notice about the people for whom `note` returns a text; `rank` puts the biggest first.
  const about = (id, group, level, note, title, detail, rank, day) => {
    const hit = all.filter(note);
    if (!hit.length) return;
    if (rank) hit.sort((a, b) => rank(b) - rank(a));
    out.push({ id, group, level, title: title(hit.length, hit), detail, people: hit.map((p) => ({ name: p.name, note: note(p) })), ...(day && { day }) });
  };
  const last = (p, key) => (p.latest[key] ? `, last ${dmy(p.latest[key])}` : "");
  const who = (k) => many(k, "person", "people");
  const sum = (hit, f) => hit.reduce((s, p) => s + f(p), 0);

  /* ---- mistakes in the data ---- */
  about("no-date", "data", "error", (p) => p.noDate && `${many(p.noDate, "row")}, ${say(p.noDatePlanned)} planned`,
    (k) => `Date is empty: ${who(k)}`, 'These rows have work but no "From" date in the Scoring Master sheet, so the work is missing when you choose dates.', (p) => p.noDatePlanned);
  about("same-day-twice", "data", "error", (p) => p.same && `${many(p.same, "day")}${last(p, "same")}`,
    (k) => `Same work counted twice: ${who(k)}`, "The same day with the same numbers is in the Scoring Master sheet more than once. Delete the extra rows.", (p) => p.same);
  about("day-repeated", "data", "warn", (p) => p.twice && `${many(p.twice, "day")}${last(p, "twice")}`,
    (k) => `Two rows with different work for one day: ${who(k)}`, "Both rows are counted. Check that the person was not imported from two sheets.", (p) => p.twice);
  about("minus-pending", "data", "error", (p) => p.minus && `${say(p.minusSum)} on ${many(p.minus, "day")}${last(p, "minus")}`,
    (k) => `Pending is below zero: ${who(k)}`, "More work is marked done than was planned. Check the Planned and Actual formulas in the person's sheet.", (p) => -p.minusSum);
  about("planned-sum", "data", "error", (p) => p.notPlanned && many(p.notPlanned, "day") + last(p, "notPlanned"),
    (k) => `Planned is not Done + Pending: ${who(k)}`, "On these days the three numbers do not add up.", (p) => p.notPlanned);
  about("done-sum", "data", "error", (p) => p.notDone && many(p.notDone, "day") + last(p, "notDone"),
    (k) => `Done is not On time + Late: ${who(k)}`, "On these days the three numbers do not add up, so the score can be wrong.", (p) => p.notDone);
  about("wrong-score", "data", "warn", (p) => p.wrong && many(p.wrong, "day") + last(p, "wrong"),
    (k) => `Score in the sheet is different from the formula: ${who(k)}`, "The dashboard calculates the score itself from On time, Late and Planned.", (p) => p.wrong);
  about("wrong-month", "data", "warn", (p) => p.wrongMonth && many(p.wrongMonth, "row") + last(p, "wrongMonth"),
    (k) => `Month does not match the date: ${who(k)}`, 'The "Month & Year" column shows another month than the "From" date, so the monthly page counts it in the wrong month.', (p) => p.wrongMonth);
  about("wrong-year", "data", "error", (p) => p.wrongYear && many(p.wrongYear, "row"),
    (k) => `Date with an impossible year: ${who(k)}`, 'The "From" date of these rows cannot be right. Type it again as DD/MM/YYYY.', (p) => p.wrongYear);
  about("no-link", "data", "warn", (p) => !p.link && "no sheet link",
    (k) => `No sheet link: ${who(k)}`, "Add the sheet to the name in the EMPLOYEE LIST tab. Without it the report of the person cannot open.");
  about("no-department", "data", "warn", (p) => p.depts.has("") && "department is empty",
    (k) => `No department: ${who(k)}`, "Fill in the department in the Scoring Master sheet.");
  about("two-departments", "data", "warn", (p) => p.depts.size > 1 && !p.depts.has("") && [...p.depts].join(", "),
    (k) => `In more than one department: ${who(k)}`, "The work is counted in both departments.");
  about("no-status", "data", "warn", (p) => !["Active", "Inactive"].includes(p.active) && `status: ${p.active === "Blank" ? "empty" : p.active}`,
    (k) => `Not marked Active or Inactive: ${who(k)}`, "Check the name in the EMPLOYEE LIST tab.");
  const names = new Map();
  for (const p of all) { const k = p.name.toLowerCase().replace(/[^a-z0-9]/g, ""); names.set(k, [...(names.get(k) || []), p]); }
  const alike = [...names.values()].filter((x) => x.length > 1).flat();
  about("same-name", "data", "warn", (p) => alike.includes(p) && [...p.depts].join(", "),
    (k) => `Names that look the same: ${who(k)}`, "It may be one person written in two ways, with the score split.");
  about("no-rows", "data", "warn", (p) => p.last && !p.noDate && p.last < yesterday && `last date ${dmy(p.last)}`,
    (k) => `No new rows: ${who(k)}`, "The data of these active people has stopped. Check that their sheet is still imported.", (p) => -p.last);
  about("never", "data", "warn", (p) => !p.ever && "no planned work at all",
    (k) => `Never had planned work: ${who(k)}`, "They are active, but no work was ever planned. Set up their sheet, or mark them Inactive.");
  about("no-work-month", "data", "warn", (p) => p.ever && p.days.size && !p.noDate && !p.month.planned && !p.today.planned && "no planned work",
    (k) => `No planned work in ${monthName}: ${who(k)}`, "They are active, but have no score this month. If they did work, check the TOTAL columns of their sheet.");

  /* ---- pending and late work ---- */
  const score = (x) => scoreOf(x), minus = (p) => -score(p.month);
  about("pending-month", "work", "warn", (p) => p.month.pending > 0 && `${say(p.month.pending)} pending of ${say(p.month.planned)}`,
    (k, hit) => `${say(sum(hit, (p) => p.month.pending))} activities pending in ${monthName}`, "Planned up to yesterday and not done yet.", (p) => p.month.pending);
  about("pending-old", "work", "warn", (p) => p.old > 0 && `${say(p.old)} pending`,
    (k, hit) => `${say(sum(hit, (p) => p.old))} activities pending from before ${monthName}`, "Old work that is still not done.", (p) => p.old);
  about("pending-yesterday", "work", "warn", (p) => p.yesterday.pending > 0 && `${say(p.yesterday.pending)} of ${say(p.yesterday.planned)}`,
    (k, hit) => `${say(sum(hit, (p) => p.yesterday.pending))} activities of yesterday are not done`, `Planned for ${dmy(yesterday)}.`, (p) => p.yesterday.pending, "yesterday");
  about("due-today", "work", "info", (p) => p.today.pending > 0 && `${say(p.today.pending)} of ${say(p.today.planned)} left`,
    (k, hit) => `${say(sum(hit, (p) => p.today.pending))} activities to do today`, `Planned for ${dmy(today)} and not done at the last sync.`, (p) => p.today.pending, "today");
  about("nothing-done", "work", "error", (p) => p.month.planned >= 5 && !p.month.actual && `0 of ${say(p.month.planned)} done`,
    (k) => `Nothing done in ${monthName}: ${who(k)}`, "At least 5 activities were planned and none is done.", (p) => p.month.planned);
  about("low-score", "work", "error", (p) => p.month.planned && score(p.month) < -50 && `score ${score(p.month)}`,
    (k) => `Score below -50 in ${monthName}: ${who(k)}`, "Too much work is late or pending.", minus);
  about("mostly-late", "work", "warn", (p) => p.month.actual >= 5 && p.month.late / p.month.actual > 0.5 && `${Math.round((p.month.late / p.month.actual) * 100)}% late`,
    (k) => `More than half done late in ${monthName}: ${who(k)}`, "The work is done, but after the planned date.", (p) => p.month.late / p.month.actual);
  const change = (p) => (p.month.planned >= 5 && p.before.planned >= 5 ? n(score(p.month) - score(p.before)) : 0);
  const fromTo = (p) => `${score(p.before)} to ${score(p.month)}`;
  about("score-down", "work", "warn", (p) => change(p) <= -10 && fromTo(p),
    (k) => `Score went down by 10 or more: ${who(k)}`, `${monthName} compared with ${lastName}.`, (p) => -change(p));

  // Departments, this month
  const depts = new Map();
  for (const p of all) { const k = [...p.depts].at(-1) || "(no department)"; depts.set(k, add(depts.get(k) || zero(), p.month)); }
  const ranked = [...depts].filter(([, x]) => x.planned).map(([dept, x]) => ({ dept, ...x, score: score(x) })).sort((a, b) => b.score - a.score);
  const list = (ds, note) => ds.map((d) => ({ name: d.dept, note: note(d), dept: true }));
  const waiting = ranked.filter((d) => d.pending > 0).sort((a, b) => b.pending - a.pending);
  if (waiting.length) out.push({ id: "dept-pending", group: "work", level: "warn", title: `Most pending work in ${monthName}: ${waiting[0].dept}`, detail: "Departments with pending work.", people: list(waiting, (d) => `${say(d.pending)} pending`) });
  if (ranked.length > 1) out.push({ id: "dept-low", group: "work", level: "warn", title: `Lowest department score in ${monthName}: ${ranked.at(-1).dept}`, detail: "The five lowest departments.", people: list(ranked.slice(-5).reverse(), (d) => `score ${d.score}`) });

  /* ---- good news ---- */
  const best = all.filter((p) => p.month.planned >= 5).sort((a, b) => score(b.month) - score(a.month) || b.month.planned - a.month.planned).slice(0, 5);
  if (best.length) out.push({ id: "best", group: "good", level: "good", title: `Best score in ${monthName}: ${best[0].name}`, detail: "The five best, with at least 5 planned activities.", people: best.map((p) => ({ name: p.name, note: `score ${score(p.month)}` })) });
  if (ranked.length) out.push({ id: "dept-best", group: "good", level: "good", title: `Best department in ${monthName}: ${ranked[0].dept}`, detail: "The five best departments.", people: list(ranked.slice(0, 5), (d) => `score ${d.score}`) });
  about("all-on-time", "good", "good", (p) => p.month.planned >= 5 && p.month.onTime >= p.month.planned && `${say(p.month.planned)} on time`,
    (k) => `Everything on time in ${monthName}: ${who(k)}`, "All planned work was done on or before the planned date.", (p) => p.month.planned);
  about("score-up", "good", "good", (p) => change(p) >= 10 && fromTo(p),
    (k) => `Score went up by 10 or more: ${who(k)}`, `${monthName} compared with ${lastName}.`, change);
  about("early", "good", "good", (p) => p.early && `${say(p.early)} done early`,
    (k) => `Work already done for the coming days: ${who(k)}`, "It was planned for a later date and is done.", (p) => p.early);
  about("no-pending", "good", "good", (p) => p.month.planned >= 5 && p.month.pending === 0 && `${say(p.month.actual)} done`,
    (k) => `No pending work in ${monthName}: ${who(k)}`, "All work planned up to yesterday is done.", (p) => p.month.actual);

  /* ---- information ---- */
  const total = all.reduce((s, p) => add(s, p.month), zero());
  if (total.planned) out.push({ id: "month-total", group: "info", level: "info", title: `${monthName}: ${Math.round((total.actual / total.planned) * 1000) / 10}% of the work is done`, detail: `${say(total.actual)} of ${say(total.planned)} activities up to yesterday: ${say(total.onTime)} on time, ${say(total.late)} late, ${say(total.pending)} pending.`, people: [] });
  const synced = syncedAt ? new Date(syncedAt) : null, hours = synced && (now - synced) / 36e5;
  if (synced && !isNaN(synced)) out.push({ id: "sync", group: hours > 3 ? "data" : "info", level: hours > 3 ? "error" : "info",
    title: hours > 3 ? `The sheet was not synced for ${hours >= 48 ? many(Math.floor(hours / 24), "day") : many(Math.floor(hours), "hour")}` : "The sheet is synced",
    detail: `Last sync: ${dmy(synced)} ${String(synced.getHours()).padStart(2, "0")}:${String(synced.getMinutes()).padStart(2, "0")}.${hours > 3 ? " The numbers may be old. Press Sync Now." : ""}`, people: [] });
  if (rows.length) out.push({ id: "loaded", group: "info", level: "info", title: `${say(rows.length)} rows of ${who(all.length)} loaded`, detail: "From the Scoring Master sheet. People marked Inactive are left out.", people: [] });

  const order = { error: 0, warn: 1, good: 2, info: 3 };
  return out.map((x, i) => [x, i]).sort(([a, i], [b, j]) => order[a.level] - order[b.level] || i - j).map(([x]) => x);
}
