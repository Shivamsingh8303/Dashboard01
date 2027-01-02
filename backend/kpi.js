/* KPI rules shared by the dashboard screen and the AI assistant.
   TWO IDENTICAL COPIES: frontend/src/kpi.js and backend/kpi.js.
   Vercel and Render build from different folders, so change both together
   (backend/test/kpi.test.js fails if they differ). */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Score filter bands - applied to each employee's overall score for the selected filters/date range.
// Closer to 0 = better. Scores above 0 count as "Best".
const SCORE_BANDS = [
  { id: "b1", label: "0 to -10 (Best)", test: (s) => s >= -10 },
  { id: "b2", label: "-10 to -30", test: (s) => s < -10 && s >= -30 },
  { id: "b3", label: "-30 to -60", test: (s) => s < -30 && s >= -60 },
  { id: "b4", label: "-60 to -100", test: (s) => s < -60 && s >= -100 },
  { id: "b5", label: "Below -100 (Worst)", test: (s) => s < -100 },
];

// Looker Studio scoring formula:
// if SUM(Planned)=0 -> 0
// else ((SUM(OnTime) + SUM(Late)*0.5) / SUM(Planned) - 1) * 100
function calcScore(planned, onTime, late) {
  if (!planned) return 0;
  return +(((onTime + late * 0.5) / planned - 1) * 100).toFixed(2);
}

// No planned work = no score. calcScore gives 0 then, which would be the best score of all.
const scoreOf = (x) => (x.planned ? calcScore(x.planned, x.onTime, x.late) : null);
// Highest score first; those without a score always come last, also with dir "asc".
const byScore = (a, b, dir = "desc") => (a == null || b == null ? (a == null) - (b == null) : dir === "asc" ? a - b : b - a);

// Parse a date that may arrive as a Date, ISO string, YYYY-MM-DD, or DD/MM/YYYY.
// Rejects plain day-numbers ("1","2","309") and junk so bad years (0001, 100-310) never form.
function parseDate(v) {
  if (v instanceof Date) return isNaN(v) ? new Date(NaN) : v;
  const s = String(v ?? "").trim();
  if (!s) return new Date(NaN);
  // DD/MM/YYYY  (raw sheet "From" format) — check FIRST since it's the real source
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const d = new Date(+m[3], +m[2] - 1, +m[1]);
    return d.getFullYear() === +m[3] ? d : new Date(NaN);
  }
  // DD-MM-YYYY
  m = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  // YYYY-MM-DD  (optionally with time, e.g. Mongo ISODate "2024-04-01T00:00:00Z")
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  // Plain number like "1","2","309" (the old day-count column) is NOT a date.
  if (/^\d{1,4}$/.test(s)) return new Date(NaN);
  // Last resort: let Date try, but reject anything before year 2000.
  const d = new Date(s);
  if (isNaN(d) || d.getFullYear() < 2000) return new Date(NaN);
  return d;
}
const pad = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDate = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
// Build monthly trend from a (date-filtered) set of rows.
function monthlyFrom(rows) {
  const map = {};
  rows.forEach((row) => {
    // Prefer the real "Month & Year" field ("04/2024"); fall back to a valid date.
    let y, mo;
    const my = String(row.monthYear || "").match(/^(\d{1,2})\/(\d{4})$/);
    if (my) { mo = +my[1] - 1; y = +my[2]; }
    else if (row.date instanceof Date && !isNaN(row.date)) { y = row.date.getFullYear(); mo = row.date.getMonth(); }
    else return; // no usable month
    if (mo < 0 || mo > 11 || y < 2000) return;
    const key = `${y}-${mo}`;
    const m = (map[key] ||= {
      key, y, mo,
      planned: 0, actual: 0, onTime: 0, late: 0, scoreSum: 0, n: 0
    });
    m.planned += row.planned; m.actual += row.actual;
    m.onTime += row.onTime; m.late += row.late; m.scoreSum += row.score; m.n++;
  });
  return Object.values(map)
    .sort((a, b) => a.y - b.y || a.mo - b.mo)
    .map((m) => ({
      key: m.key, y: m.y, mo: m.mo,
      month: `${MONTHS[m.mo]} '${String(m.y).slice(2)}`,
      score: scoreOf(m),
      activities: m.actual,
      completion: m.planned ? Math.min(100, +((m.actual / m.planned) * 100).toFixed(1)) : 0,
    }));
}

// Build yearly trend from a (date-filtered) set of rows.
function yearlyFrom(rows) {
  const map = {};
  rows.forEach((row) => {
    // Prefer the real "Year" field (2024); fall back to monthYear, then a valid date.
    let y = parseInt(String(row.year || "").trim(), 10);
    if (!(y >= 2000 && y <= 2100)) {
      const my = String(row.monthYear || "").match(/\/(\d{4})$/);
      if (my) y = +my[1];
      else if (row.date instanceof Date && !isNaN(row.date)) y = row.date.getFullYear();
      else return;
    }
    if (!(y >= 2000 && y <= 2100)) return;
    const a = (map[y] ||= { year: `${y}`, planned: 0, actual: 0, onTime: 0, late: 0, scoreSum: 0, n: 0 });
    a.planned += row.planned; a.actual += row.actual;
    a.onTime += row.onTime; a.late += row.late; a.scoreSum += row.score; a.n++;
  });
  return Object.values(map)
    .sort((a, b) => +a.year - +b.year)
    .map((a) => ({
      year: a.year,
      score: scoreOf(a),
      productivity: a.planned ? Math.min(100, +((a.actual / a.planned) * 100).toFixed(1)) : 0,
      activities: a.actual,
    }));
}

/* Aggregate per-employee performance within a set of rows (e.g. one month/year). */
function employeesFrom(rows) {
  const map = {};
  rows.forEach((r) => {
    const e = (map[r.name] ||= {
      id: r.name, name: r.name, dept: r.dept, active: r.active,
      planned: 0, actual: 0, onTime: 0, late: 0, pending: 0, scoreSum: 0, n: 0
    });
    e.planned += r.planned; e.actual += r.actual; e.onTime += r.onTime;
    e.late += r.late; e.pending += r.pending; e.scoreSum += r.score; e.n++;
    e.active = r.active;
  });
  return Object.values(map)
    .map((e) => ({ ...e, score: scoreOf(e) }))
    .sort((a, b) => byScore(a.score, b.score)); // high score = best
}

// Clean one raw row. Supports compact arrays [date,name,dept,planned,actual,late,onTime,pending,score,week,monthYear,quarter,active,year]
// and objects from the Node backend (toFrontendRow shape).
const normalizeRow = (x, i) => {
  // Map compact array -> object first
  const o = Array.isArray(x) ? {
    date: x[0], name: x[1], dept: x[2], planned: x[3], actual: x[4],
    late: x[5], onTime: x[6], pending: x[7], score: x[8], week: x[9],
    monthYear: x[10], quarter: x[11], active: x[12], year: x[13],
  } : x;
  let score = Number(o.score);
  if (!isFinite(score) || Math.abs(score) > 100000) score = 0;
  score = Math.round(score * 100) / 100;
  const rawStatus = String(o.active || "").trim();
  const lc = rawStatus.toLowerCase();
  let status;
  if (lc === "") status = "Blank";
  else if (lc.includes("n/a") || lc === "#n/a") status = "#N/A";
  else if (lc.includes("inactive") || lc.includes("not")) status = "Inactive";
  else if (lc.includes("active")) status = "Active";
  else status = rawStatus;
  return {
    id: i, name: String(o.name || "").trim(), link: String(o.link || "").trim(), dept: String(o.dept || "").trim(),
    // "date" already comes from the backend's "From" field (the real date).
    date: parseDate(o.date),
    planned: Number(o.planned) || 0, actual: Number(o.actual) || 0,
    onTime: Number(o.onTime) || 0, late: Number(o.late) || 0,
    pending: Number(o.pending) || 0, score, active: status,
    week: String(o.week || "").trim(),
    monthYear: String(o.monthYear || "").trim(),
    quarter: String(o.quarter || "").trim(),
    year: String(o.year || "").trim(),
  };
};


// Rows left after the dashboard filters (department, status, dates, search, score band).
function filterRows(rows, { dept = [], status = [], score = "", scoreMin = "", scoreMax = "", start = null, end = null, search = "", today = new Date() } = {}) {
  const s = start ? new Date(start.getFullYear(), start.getMonth(), start.getDate()) : null;
  const e = end ? new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59) : null;
  // Work planned for a coming date is not due yet: it is neither pending nor part of the score.
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const deptSet = new Set(dept.map((d) => d.toUpperCase()));
  const base = rows.filter((r) => {
    const validDate = r.date instanceof Date && !isNaN(r.date);
    return !(validDate && r.date >= tomorrow) && (!dept.length || deptSet.has(String(r.dept).toUpperCase())) &&
      (!status.length || status.includes(r.active)) &&
      (!s || (validDate && r.date >= s)) && (!e || (validDate && r.date <= e)) &&
      (!search || r.name.toLowerCase().includes(search.toLowerCase()) ||
        r.dept.toLowerCase().includes(search.toLowerCase()));
  });
  // Score filter: score is per employee (same formula as the table), so compute it per person first.
  let band = SCORE_BANDS.find((b) => b.id === score);
  if (score === "custom") {
    const a = scoreMin === "" ? -Infinity : Number(scoreMin);
    const b = scoreMax === "" ? Infinity : Number(scoreMax);
    const lo = Math.min(a, b), hi = Math.max(a, b); // works whichever box holds the bigger number
    band = (scoreMin === "" && scoreMax === "") || isNaN(lo) || isNaN(hi) ? null
      : { test: (s) => s >= lo && s <= hi };
  }
  if (!band) return base;
  const agg = {};
  base.forEach((r) => {
    const a = (agg[r.name] ||= { planned: 0, onTime: 0, late: 0 });
    a.planned += r.planned; a.onTime += r.onTime; a.late += r.late;
  });
  const keep = new Set(Object.keys(agg).filter((k) => agg[k].planned && band.test(scoreOf(agg[k]))));
  return base.filter((r) => keep.has(r.name));
}

// Per-person totals (rows are daily records).
function aggregateEmployees(rows) {
  const map = {};
  rows.forEach((r) => {
    const e = (map[r.name] ||= {
      id: r.name, name: r.name, link: "", dept: r.dept, active: r.active,
      planned: 0, actual: 0, onTime: 0, late: 0, pending: 0, scoreSum: 0, n: 0
    });
    if (/^https?:\/\//i.test(r.link || "") || !e.link) e.link = r.link;
    e.planned += r.planned; e.actual += r.actual; e.onTime += r.onTime;
    e.late += r.late; e.pending += r.pending; e.scoreSum += r.score; e.n++;
    e.active = r.active;
  });
  const list = Object.values(map).map((e) => ({ ...e, score: scoreOf(e) }));
  return list;
}

// Totals behind the KPI cards.
function kpiTotals(rows) {
  const byPerson = {};
  rows.forEach((r) => { (byPerson[r.name] ||= { active: r.active }).active = r.active; });
  const people = Object.keys(byPerson);
  const total = people.length;
  const active = people.filter((p) => byPerson[p].active === "Active").length;
  const records = rows.length;
  const planned = rows.reduce((s, r) => s + r.planned, 0);
  const actual = rows.reduce((s, r) => s + r.actual, 0);
  const pending = rows.reduce((s, r) => s + r.pending, 0);
  // Work first, formula once: a simple average of the daily scores would count every day without work as a perfect 0.
  const avg = calcScore(planned, rows.reduce((s, r) => s + r.onTime, 0), rows.reduce((s, r) => s + r.late, 0));
  return {
    total, active, inactive: total - active, records, planned, actual, pending,
    avg: avg.toFixed(2),
    completion: planned ? Math.min(100, (actual / planned) * 100).toFixed(1) : "0",
  };
}

// One person's score in the latest week, month and year of these rows, by the date of the work.
// The week number alone is not enough: every year has a week 53.
function latestScores(rows) {
  const dated = rows.filter((r) => r.date instanceof Date && !isNaN(r.date));
  if (!dated.length) return { weekly: null, monthly: null, yearly: null };
  const last = dated.reduce((a, b) => (b.date > a.date ? b : a)), y = last.date.getFullYear(), m = last.date.getMonth();
  const from = new Date(y, m, last.date.getDate() - 6);
  const score = (test) => {
    const s = { planned: 0, onTime: 0, late: 0 };
    for (const r of dated) if (test(r)) { s.planned += r.planned; s.onTime += r.onTime; s.late += r.late; }
    return scoreOf(s);
  };
  return {
    weekly: score((r) => r.date >= from && r.week === last.week),
    monthly: score((r) => r.date.getFullYear() === y && r.date.getMonth() === m),
    yearly: score((r) => r.date.getFullYear() === y),
  };
}

// The name of the week, month or year a row belongs to, for the "Scoring View" table.
function periodLabel(r, by) {
  const ok = r.date instanceof Date && !isNaN(r.date);
  if (!ok) return "No date in the sheet";
  const y = r.date.getFullYear(), m = pad(r.date.getMonth() + 1);
  return by === "week" ? `Week ${r.week || "?"} · ${y}` : by === "month" ? `${m}/${y}` : String(y);
}

// Per-department totals, with the best and lowest scoring person of each.
function aggregateDepartments(rows, empAgg = aggregateEmployees(rows)) {
  const map = {};
  rows.forEach((r) => {
    const d = (map[r.dept] ||= { dept: r.dept, count: 0, score: 0, planned: 0, actual: 0, pending: 0, onTime: 0, late: 0 });
    d.count++; d.score += r.score; d.planned += r.planned; d.actual += r.actual;
    d.pending += r.pending; d.onTime += r.onTime; d.late += r.late;
  });
  // Highest and lowest scoring doer per department (only doers with planned work).
  const best = {}, worst = {};
  empAgg.forEach((e) => {
    if (!e.planned || !map[e.dept]) return;
    if (!best[e.dept] || e.score > best[e.dept].score) best[e.dept] = e;
    if (!worst[e.dept] || e.score < worst[e.dept].score) worst[e.dept] = e;
  });
  return Object.values(map).map((d) => ({
    ...d, avg: scoreOf(d),
    top: best[d.dept] || null,
    low: worst[d.dept] || null,
    completion: d.planned ? Math.min(100, +((d.actual / d.planned) * 100).toFixed(1)) : 0,
    onTimePct: d.actual ? +((d.onTime / d.actual) * 100).toFixed(1) : 0,
    latePct: d.actual ? +((d.late / d.actual) * 100).toFixed(1) : 0,
  })).sort((a, b) => byScore(a.avg, b.avg));
}

export {
  MONTHS, SCORE_BANDS, monthlyFrom, yearlyFrom, employeesFrom, calcScore, scoreOf, byScore, parseDate, pad, toKey, fmtDate,
  normalizeRow, filterRows, aggregateEmployees, aggregateDepartments, kpiTotals, latestScores, periodLabel,
};
