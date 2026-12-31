// Read-only data functions the assistant can call. All maths happens here, never in Gemini.
import {
  filterRows, aggregateEmployees, aggregateDepartments, kpiTotals, monthlyFrom, yearlyFrom, calcScore, fmtDate,
} from "../kpi.js";
import { config } from "./config.js";

export const PERIODS = ["today", "yesterday", "this_week", "last_week", "last_7_days", "last_30_days", "this_month", "last_month",
  "this_quarter", "this_year", "last_year", "all", "custom"];
const METRICS = ["score", "completion", "pending", "late", "planned", "actual"];
const STATUSES = ["Active", "Inactive", "#N/A", "Blank"];
const WEIGHTED = "weighted score = ((on-time + late x 0.5) / planned - 1) x 100; 0 is the normal best, more negative is worse";

const nf = (n) => Number(Number(n).toFixed(2)).toLocaleString("en-IN");
const pct = (n) => `${n}%`;
const day = (y, m, d) => new Date(y, m, d);

// Today's date in India, as a local-midnight Date like the dashboard rows use.
export function todayIST(now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now).split("-").map(Number);
  return day(y, m - 1, d);
}

export function parseDMY(v) {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(String(v ?? "").trim());
  if (!m) return null;
  const d = day(+m[3], +m[2] - 1, +m[1]);
  return d.getFullYear() === +m[3] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] ? d : null;
}

export function periodRange(period, from, to, now = todayIST()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const q = Math.floor(m / 3) * 3, mon = d - ((now.getDay() + 6) % 7); // weeks start on Monday
  switch (period) {
    case "today": return [now, now];
    case "yesterday": return [day(y, m, d - 1), day(y, m, d - 1)];
    case "this_week": return [day(y, m, mon), day(y, m, mon + 6)];
    case "last_week": return [day(y, m, mon - 7), day(y, m, mon - 1)];
    case "last_7_days": return [day(y, m, d - 6), now];
    case "last_30_days": return [day(y, m, d - 29), now];
    case "this_month": return [day(y, m, 1), day(y, m + 1, 0)];
    case "last_month": return [day(y, m - 1, 1), day(y, m, 0)];
    case "this_quarter": return [day(y, q, 1), day(y, q + 3, 0)];
    case "this_year": return [day(y, 0, 1), day(y, 11, 31)];
    case "last_year": return [day(y - 1, 0, 1), day(y - 1, 11, 31)];
    case "all": return [null, null];
    case "custom": {
      const a = parseDMY(from), b = parseDMY(to || from);
      if (!a || !b) throw new InputError("Dates must be real dates written as DD/MM/YYYY.");
      if (a > b) throw new InputError("The from date is after the to date.");
      return [a, b];
    }
    default: throw new InputError(`Unknown period. Use one of: ${PERIODS.join(", ")}.`);
  }
}

export class InputError extends Error {}

/* ---------- name matching ---------- */
const norm = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// -> { hit } or { choices } (several fit) or { suggestions } (none fit)
export function matchName(input, names) {
  const q = norm(input);
  if (!q) return { suggestions: [] };
  const exact = names.filter((n) => norm(n) === q);
  if (exact.length) return { hit: exact[0] };
  const words = q.split(" ");
  const part = names.filter((n) => { const t = norm(n).split(" "); return words.every((w) => t.some((x) => x.startsWith(w))); });
  if (part.length === 1) return { hit: part[0] };
  if (part.length) return { choices: part.slice(0, 8) };
  const near = names
    .map((n) => { const t = norm(n).split(" "); return [n, Math.max(...words.map((w) => Math.min(...t.map((x) => distance(w, x)))))]; })
    .filter(([, d]) => d <= 2).sort((a, b) => a[1] - b[1]);
  return { suggestions: near.slice(0, 5).map(([n]) => n) };
}

class NameError extends Error {
  constructor(kind, input, r) { super("name"); this.result = r.choices ? { needChoice: kind, asked: input, choices: r.choices } : { notFound: kind, asked: input, suggestions: r.suggestions }; }
}

/* ---------- screen filters sent by the browser: check everything ---------- */
export function cleanFilters(f) {
  const o = f && typeof f === "object" ? f : {};
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.slice(0, 60)).slice(0, 50) : []);
  const numStr = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? "" : String(Number(v)));
  return {
    dept: list(o.dept), status: list(o.status).filter((s) => STATUSES.includes(s)),
    score: ["b1", "b2", "b3", "b4", "b5", "custom"].includes(o.score) ? o.score : "",
    scoreMin: numStr(o.scoreMin), scoreMax: numStr(o.scoreMax),
    start: parseDMY(o.start), end: parseDMY(o.end),
    search: typeof o.search === "string" ? o.search.slice(0, 80) : "",
  };
}

export function describeFilters(f) {
  const out = [];
  if (f.dept.length) out.push(`Department: ${f.dept.join(", ")}`);
  if (f.status.length) out.push(`Status: ${f.status.join(", ")}`);
  if (f.score) out.push(f.score === "custom" ? `Score: ${f.scoreMin || "any"} to ${f.scoreMax || "any"}` : `Score band: ${{ b1: "0 to -10", b2: "-10 to -30", b3: "-30 to -60", b4: "-60 to -100", b5: "below -100" }[f.score]}`);
  if (f.search) out.push(`Search: ${f.search}`);
  if (f.employee) out.push(`Employee: ${f.employee}`);
  return out.join(" | ") || "none";
}

export function describePeriod(start, end) {
  if (!start && !end) return "All dates";
  if (start && end && +start === +end) return fmtDate(start);
  return `${start ? fmtDate(start) : "start"} to ${end ? fmtDate(end) : "latest"}`;
}

/* ---------- function definitions ---------- */
const P = {
  period: { type: "string", enum: PERIODS, description: "Leave out to use the period filter active on the user's screen. 'all' = every date. 'custom' needs from and to." },
  from: { type: "string", description: "DD/MM/YYYY, only with period custom" },
  to: { type: "string", description: "DD/MM/YYYY, only with period custom" },
  department: { type: "string", description: "Department name in English letters. 'all' ignores the screen's department filter. Leave out to use the screen filter." },
  employee: { type: "string", description: "Person name, always written in English letters" },
  status: { type: "string", enum: STATUSES, description: "Employee status" },
  limit: { type: "integer", description: `How many rows, 1 to ${config.maxRows}` },
};
const def = (name, description, keys, extra = {}, required = []) => ({
  type: "function", name, description,
  parameters: { type: "object", properties: { ...Object.fromEntries(keys.map((k) => [k, P[k]])), ...extra }, required },
});
const F = ["period", "from", "to", "department", "status"];

export const definitions = [
  def("getKpiSummary", "Overall KPI card totals: employees, planned, completed, pending, average score, completion rate.", F),
  def("getDepartmentScore", "Score and activity details of one department, or a list of all departments.", F),
  def("getEmployeeScore", "Score and activity totals of one person.", ["employee", ...F], {}, ["employee"]),
  def("comparePeriods", "Compare two periods (growth, change, better or worse).", ["department", "employee", "status"], {
    periodA: { ...P.period, description: "Earlier period" }, fromA: P.from, toA: P.to,
    periodB: { ...P.period, description: "Later period" }, fromB: P.from, toB: P.to,
  }, ["periodA", "periodB"]),
  def("getTopBottom", "Rank employees or departments: highest or lowest by score, completion, pending, late, planned or actual.", [...F, "limit"], {
    by: { type: "string", enum: ["employee", "department"] },
    order: { type: "string", enum: ["highest", "lowest"], description: "For score, highest = best performer" },
    metric: { type: "string", enum: METRICS },
  }, ["by", "order"]),
  def("getPendingItems", "Total pending activities and who or which department has the most.", [...F, "limit"], { by: { type: "string", enum: ["employee", "department"] } }),
  def("getTrend", "Monthly or yearly score, completion and activities over time.", ["employee", ...F], { by: { type: "string", enum: ["month", "year"] } }, ["by"]),
  def("searchRecords", "Individual daily records, newest first.", ["employee", ...F, "limit"], { onlyPending: { type: "boolean" } }),
];

/* ---------- the functions ---------- */
export function createFunctions(store, screenFilters, now = todayIST()) {
  const all = store.rows;
  const limitOf = (v, d) => Math.min(config.maxRows, Math.max(1, Math.trunc(Number(v)) || d));
  const pick = (v, list, d) => {
    if (v == null || v === "") return d;
    if (!list.includes(v)) throw new InputError(`Use one of: ${list.join(", ")}.`);
    return v;
  };

  function select(a = {}, sourcePage) {
    const f = { ...screenFilters };
    if (a.department) {
      f.search = "";
      if (norm(a.department) === "all") f.dept = [];
      else {
        const names = [...new Set(all.map((r) => r.dept.toUpperCase()))].filter(Boolean);
        const r = matchName(a.department, names);
        if (!r.hit) throw new NameError("department", a.department, r);
        f.dept = [r.hit];
      }
    }
    if (a.employee) {
      const r = matchName(a.employee, [...new Set(all.map((x) => x.name))]);
      if (!r.hit) throw new NameError("employee", a.employee, r);
      f.employee = r.hit; f.search = "";
      if (!a.department) f.dept = []; // a named person is looked up in every department
      f.score = "";
    }
    if (a.status) f.status = [pick(a.status, STATUSES)];
    const period = a.period || (a.from ? "custom" : "");
    if (period) [f.start, f.end] = periodRange(pick(period, PERIODS), a.from, a.to, now);
    let rows = filterRows(all, f);
    if (f.employee) rows = rows.filter((r) => r.name === f.employee);
    const meta = { source: sourcePage, period: describePeriod(f.start, f.end), filters: describeFilters(f) };
    let maxDate = null;
    for (const r of rows) if (!isNaN(r.date) && r.date.getFullYear() <= now.getFullYear() + 10 && (!maxDate || r.date > maxDate)) maxDate = r.date; // skips mistyped years
    if (maxDate && maxDate > now) meta.note = `Includes work scheduled after today, up to ${fmtDate(maxDate)}`;
    return { rows, f, meta };
  }

  const totals = (rows) => {
    const s = { planned: 0, actual: 0, onTime: 0, late: 0, pending: 0 };
    for (const r of rows) for (const k in s) s[k] += r[k];
    return { ...s, score: calcScore(s.planned, s.onTime, s.late), completion: s.planned ? +((s.actual / s.planned) * 100).toFixed(1) : 0 };
  };
  const show = (x) => ({ score: x.score, planned: nf(x.planned), completed: nf(x.actual), onTime: nf(x.onTime), late: nf(x.late), pending: nf(x.pending), completionRate: pct(x.completion) });
  const people = (rows) => aggregateEmployees(rows).map((e) => ({ ...e, completion: e.planned ? +((e.actual / e.planned) * 100).toFixed(1) : 0 }));
  const depts = (rows) => aggregateDepartments(rows).map((d) => ({ ...d, name: d.dept, score: d.avg ?? 0 }));
  const who = (e) => (e ? { name: e.name, score: e.score } : null);
  const done = (sel, data) => (sel.rows.length ? { ...data, meta: sel.meta } : { noData: true, meta: sel.meta });

  const impl = {
    getKpiSummary(a) {
      const sel = select(a, "KPI cards");
      const k = kpiTotals(sel.rows);
      return done(sel, {
        totalEmployees: nf(k.total), activeEmployees: nf(k.active), planned: nf(k.planned), completed: nf(k.actual), pending: nf(k.pending),
        completionRate: pct(k.completion), averageScore: +k.avg, averageScoreMeaning: "Average Score card: simple average of all row scores",
        weightedScore: totals(sel.rows).score, weightedScoreMeaning: WEIGHTED,
      });
    },
    getDepartmentScore(a) {
      const sel = select(a, "Department Score");
      const list = depts(sel.rows);
      return done(sel, {
        scoreMeaning: WEIGHTED, totalDepartments: list.length,
        departments: list.slice(0, config.maxRows).map((d) => ({ department: d.name, ...show(d), onTimeRate: pct(d.onTimePct), lateRate: pct(d.latePct), best: who(d.top), lowest: who(d.low) })),
        ...(list.length > config.maxRows ? { truncated: "Best scores first; use getTopBottom for the lowest" } : {}),
      });
    },
    getEmployeeScore(a) {
      if (!a.employee) throw new InputError("Employee name is required.");
      const sel = select(a, "Employee Performance");
      return done(sel, { scoreMeaning: WEIGHTED, employee: sel.f.employee, department: sel.rows[0]?.dept, status: sel.rows.at(-1)?.active, ...show(totals(sel.rows)) });
    },
    comparePeriods(a) {
      const base = { department: a.department, employee: a.employee, status: a.status };
      const A = select({ ...base, period: a.periodA, from: a.fromA, to: a.toA }, "Employee Performance");
      const B = select({ ...base, period: a.periodB, from: a.fromB, to: a.toB }, "Employee Performance");
      const meta = { source: "Dashboard scores", period: `${A.meta.period} vs ${B.meta.period}`, filters: B.meta.filters, ...(A.meta.note || B.meta.note ? { note: B.meta.note || A.meta.note } : {}) };
      if (!A.rows.length || !B.rows.length) return { noData: true, missing: [!A.rows.length && A.meta.period, !B.rows.length && B.meta.period].filter(Boolean), meta };
      const x = totals(A.rows), y = totals(B.rows);
      const change = {};
      for (const k of ["planned", "actual", "late", "pending"]) change[k === "actual" ? "completed" : k] = { difference: nf(y[k] - x[k]), percent: x[k] ? pct(+(((y[k] - x[k]) / x[k]) * 100).toFixed(1)) : "not available" };
      change.score = { points: +(y.score - x.score).toFixed(2), direction: y.score > x.score ? "better" : y.score < x.score ? "worse" : "same" };
      change.completionRate = { points: +(y.completion - x.completion).toFixed(1) };
      return { scoreMeaning: WEIGHTED, periodA: { period: A.meta.period, ...show(x) }, periodB: { period: B.meta.period, ...show(y) }, changeFromAToB: change, meta };
    },
    getTopBottom(a) {
      const by = pick(a.by, ["employee", "department"], "employee"), order = pick(a.order, ["highest", "lowest"], "highest"), metric = pick(a.metric, METRICS, "score");
      const sel = select(a, by === "employee" ? "Employee Performance" : "Department Score");
      const every = by === "employee" ? people(sel.rows) : depts(sel.rows);
      const list = every.filter((x) => x.planned > 0);
      list.sort((x, y) => (order === "highest" ? y[metric] - x[metric] : x[metric] - y[metric]) || x.name.localeCompare(y.name));
      return done(sel, {
        scoreMeaning: WEIGHTED, by, order, metric, rankedCount: list.length,
        leftOut: every.length - list.length ? `${every.length - list.length} with no planned work are not ranked` : undefined,
        rows: list.slice(0, limitOf(a.limit, 5)).map((x, i) => ({ rank: i + 1, name: x.name, ...(by === "employee" ? { department: x.dept } : {}), ...show(x) })),
      });
    },
    getPendingItems(a) {
      const by = pick(a.by, ["employee", "department"], "department");
      const sel = select(a, by === "employee" ? "Employee Performance" : "Department Score");
      const list = (by === "employee" ? people(sel.rows) : depts(sel.rows)).filter((x) => x.pending > 0).sort((x, y) => y.pending - x.pending);
      return done(sel, {
        totalPending: nf(totals(sel.rows).pending), by, withPending: list.length,
        rows: list.slice(0, limitOf(a.limit, 5)).map((x) => ({ name: x.name, pending: nf(x.pending), planned: nf(x.planned) })),
      });
    },
    getTrend(a) {
      const by = pick(a.by, ["month", "year"], "month");
      const sel = select(a, by === "month" ? "Monthly Analytics" : "Yearly Analytics");
      const dated = a.period || a.from || sel.f.end; // no end date: stop at the current month or year
      const list = by === "month"
        ? monthlyFrom(sel.rows).filter((m) => dated || m.y < now.getFullYear() || (m.y === now.getFullYear() && m.mo <= now.getMonth()))
          .filter((m) => m.activities || m.score) // a month with no planned work has no score
          .map((m) => ({ period: m.month, score: m.score, completed: nf(m.activities), completionRate: pct(m.completion) }))
        : yearlyFrom(sel.rows).filter((y) => dated || Number(y.year) <= now.getFullYear()).filter((y) => y.activities || y.score).map((y) => ({ period: y.year, score: y.score, completed: nf(y.activities), completionRate: pct(y.productivity) }));
      if (!dated && sel.meta.note) sel.meta.note = `The current ${by} includes work planned until the ${by} ends`; // later periods were left out above
      return done(sel, { scoreMeaning: WEIGHTED, by, rows: list.slice(-config.maxRows) });
    },
    searchRecords(a) {
      const sel = select(a, "Daily records");
      let rows = sel.rows.filter((r) => !isNaN(r.date) && r.date.getFullYear() <= now.getFullYear() + 10 && (a.period || a.from || sel.f.end || r.date <= now));
      if (!a.period && !a.from && !sel.f.end) delete sel.meta.note; // later days were left out above
      if (a.onlyPending) rows = rows.filter((r) => r.pending > 0);
      const list = [...rows].sort((x, y) => y.date - x.date).slice(0, limitOf(a.limit, 10));
      return done({ ...sel, rows: list }, {
        totalMatching: nf(rows.length),
        rows: list.map((r) => ({ date: fmtDate(r.date), name: r.name, department: r.dept, planned: nf(r.planned), completed: nf(r.actual), late: nf(r.late), pending: nf(r.pending), rowScore: r.score })),
      });
    },
  };

  return function run(name, args) {
    if (!Object.hasOwn(impl, name)) return { error: "Unknown function." };
    try {
      return impl[name](args && typeof args === "object" ? args : {});
    } catch (e) {
      if (e instanceof NameError) return e.result;
      if (e instanceof InputError) return { error: e.message };
      throw e;
    }
  };
}
