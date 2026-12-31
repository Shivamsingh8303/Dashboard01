// The numbers of the FMS pages. Days are whole Google day numbers. Nothing here reads a sheet or a database.
// A system counts with the jobs of its Data Feeder, like the score in the sheet itself. Stages and doers count with the work tabs.
export const EPOCH = 25569;
export const toDay = (iso) => (/^\d{4}-\d\d-\d\d$/.test(iso || "") && Number.isFinite(Date.parse(iso)) ? Date.parse(iso) / 86400_000 + EPOCH : null);
export const toIso = (n) => (n ? new Date((n - EPOCH) * 86400_000).toISOString().slice(0, 10) : null);
export const today = (now = Date.now()) => Math.floor((now + 19800_000) / 86400_000) + EPOCH; // Indian time
export const monday = (n) => n - ((((n - 2) % 7) + 7) % 7);

// line: [planned, onTime, late, pending, overdue, delay days together, delayed jobs, longest open wait in days, its row, its stage]
const PLANNED = 0, ON_TIME = 1, LATE = 2, PENDING = 3, OVERDUE = 4, DELAY = 5, DELAYED = 6, WORST = 7;
const blank = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

// A job belongs to the period of its Plan date. It is done when its Actual date is not after the last day of the period.
export function add(line, planned, actual, start, end, now, row = 0, stage = 0) {
  if (planned >= start && planned <= end) {
    line[PLANNED]++;
    if (actual && actual <= end) line[actual <= planned ? ON_TIME : LATE]++; else line[PENDING]++;
    const behind = (actual && actual <= end ? actual : Math.max(planned, Math.min(end, now))) - planned;
    if (behind > 0) { line[DELAY] += behind; line[DELAYED]++; }
  }
  if (!actual && planned < now) { // still open today, from any week
    line[OVERDUE]++;
    if (now - planned > line[WORST]) { line[WORST] = now - planned; line[8] = row; line[9] = stage; }
  }
}
export const score = (l) => (l[PLANNED] ? ((l[ON_TIME] + l[LATE] / 2) / l[PLANNED] - 1) * 100 : null);

export function systemLine(data, start, end, now) {
  const line = blank(), J = data.jobs;
  for (let i = 0; i < J.length; i += 2) add(line, J[i], J[i + 1], start, end, now);
  return line;
}
// One line for every stage and doer: [stage, doer, line]
export function cells(data, start, end, now) {
  const W = data.work, map = new Map();
  for (let i = 0; i < W.length; i += 5) {
    const planned = W[i], actual = W[i + 1];
    if (!((planned >= start && planned <= end) || (!actual && planned < now))) continue;
    const k = W[i + 2] * 10000 + W[i + 3];
    let line = map.get(k);
    if (!line) map.set(k, (line = blank()));
    add(line, planned, actual, start, end, now, W[i + 4], W[i + 2]);
  }
  return [...map].map(([k, line]) => [Math.floor(k / 10000), k % 10000, line]);
}

const AGES = [7, 30]; // overdue up to a week, up to a month, longer
export function rightNow(list, now) {
  const from = monday(now), out = { dueToday: 0, dueOpen: 0, doneToday: 0, week: 0, weekDone: 0, ages: [0, 0, 0] };
  for (const s of list) for (let i = 0; i < s.jobs.length; i += 2) {
    const p = s.jobs[i], a = s.jobs[i + 1];
    if (p === now) { out.dueToday++; if (!a) out.dueOpen++; }
    if (a === now) out.doneToday++;
    if (p >= from && p <= now) { out.week++; if (a) out.weekDone++; }
    if (!a && p < now) out.ages[now - p <= AGES[0] ? 0 : now - p <= AGES[1] ? 1 : 2]++;
  }
  return out;
}
export function lastDone(data, now) { let last = 0; for (let i = 1; i < data.jobs.length; i += 2) if (data.jobs[i] <= now && data.jobs[i] > last) last = data.jobs[i]; return last; }

// The sheet's own score tab and the same days counted here.
export function compare(data, now) {
  const o = data.own;
  if (!o) return null;
  const l = systemLine(data, o.start, o.end, now), mine = { planned: l[PLANNED], done: l[ON_TIME] + l[LATE], onTime: l[ON_TIME] };
  return { start: toIso(o.start), end: toIso(o.end), own: { planned: o.planned, done: o.done, onTime: o.onTime }, mine, same: ["planned", "done", "onTime"].every((k) => o[k] === mine[k]) };
}

// Everything the pages show for a period. The page adds the lines up by department, doer or stage.
export function period(list, start, end, now) {
  const days = end - start + 1, before = [start - days, start - 1];
  return {
    start: toIso(start), end: toIso(end), today: toIso(now), before: before.map(toIso), now: rightNow(list, now),
    systems: list.map((s) => ({
      id: s.id, line: systemLine(s, start, end, now), prev: systemLine(s, ...before, now).slice(0, 4),
      cells: cells(s, start, end, now), prevCells: cells(s, ...before, now).filter((c) => c[2][PLANNED]).map(([a, b, l]) => [a, b, l.slice(0, 4)]), lastDone: toIso(lastDone(s, now)),
    })),
  };
}

// Monday to Sunday. The newest week ends yesterday, so work of today does not count as pending yet.
export function weeks(list, count, now) {
  const last = monday(now - 1), all = Array.from({ length: count }, (_, i) => last - 7 * (count - 1 - i));
  return {
    weeks: all.map((w) => ({ start: toIso(w), end: toIso(Math.min(w + 6, now - 1)) })),
    systems: list.map((s) => ({
      id: s.id, lines: all.map((w) => systemLine(s, w, Math.min(w + 6, now - 1), now).slice(0, 4)),
      doers: (() => { const m = new Map(); all.forEach((w, i) => { for (const [, d, l] of cells(s, w, Math.min(w + 6, now - 1), now)) if (l[PLANNED]) { if (!m.has(d)) m.set(d, all.map(() => [0, 0, 0, 0])); const t = m.get(d)[i]; for (let c = 0; c < 4; c++) t[c] += l[c]; } }); return [...m]; })(),
    })),
  };
}

// Every department of the dashboard. One that owns no system is shown by the work of its people: `people` holds the names
// that stand in the sheets exactly as in the employee list, or as the department itself ("AVINASH MASTER").
const nameKey = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
export function departments(list, employees) {
  const owners = new Set(list.flatMap((s) => s.depts)), found = new Map(), inSheets = new Set(list.flatMap((s) => s.doers.map(nameKey)));
  for (const e of employees) {
    const d = nameKey(e.dept).toUpperCase();
    if (!d || owners.has(d)) continue;
    if (!found.has(d)) found.set(d, new Set([nameKey(d)]));
    found.get(d).add(nameKey(e.name));
  }
  return { depts: [...owners, ...found.keys()].sort((a, b) => a.localeCompare(b)), people: Object.fromEntries([...found].map(([d, names]) => [d, [...names].filter((n) => inSheets.has(n))])) };
}
const belongs = (people, dept) => (people?.[dept] ? new Set(people[dept]) : null);

// The jobs behind a number. what: planned | done | onTime | late | pending | overdue
export function jobs(list, f, now, people, max = 200) {
  const team = belongs(people, f.dept);
  const start = toDay(f.start) ?? 0, end = toDay(f.end) ?? now - 1, hits = [], name = String(f.doer ?? "").toLowerCase();
  for (const s of list) {
    if ((f.system && s.id !== f.system) || (f.dept && !team && !s.depts.includes(f.dept))) continue;
    const W = s.work;
    for (let i = 0; i < W.length; i += 5) {
      const p = W[i], a = W[i + 1], late = f.what === "overdue";
      if (f.stage != null && W[i + 2] !== f.stage) continue;
      if (f.doer != null && s.doers[W[i + 3]].toLowerCase() !== name) continue;
      if (team && !team.has(nameKey(s.doers[W[i + 3]]))) continue;
      if (late ? a || p >= now : p < start || p > end) continue;
      const done = a && a <= end;
      if (!late && ((f.what === "done" && !done) || (f.what === "pending" && done) || (f.what === "onTime" && !(done && a <= p)) || (f.what === "late" && !(done && a > p)))) continue;
      hits.push([s, i, (a || now) - p]);
    }
  }
  hits.sort((x, y) => (f.what === "overdue" || f.what === "late" ? y[2] - x[2] : y[0].work[y[1]] - x[0].work[x[1]]));
  return { total: hits.length, rows: hits.slice(0, max).map(([s, i, days]) => {
    const st = s.stages[s.work[i + 2]], row = s.work[i + 4];
    return { system: s.name, stage: st.name, doer: s.doers[s.work[i + 3]], planned: toIso(s.work[i]), actual: toIso(s.work[i + 1]), days: Math.max(0, days), row, tab: st.tab, url: `https://docs.google.com/spreadsheets/d/${s.id}/edit#gid=${st.gid}&range=${st.planned}${row}` };
  }) };
}

// For the reminders: every doer with open jobs whose Plan date has passed, and every HOD with the jobs of their own systems that wait `days` or longer.
export function lateWork(list, now, days, people = {}, show = 8) {
  const doers = new Map(), heads = new Map();
  for (const s of list) for (let i = 0; i < s.work.length; i += 5) {
    const p = s.work[i], wait = now - p;
    if (s.work[i + 1] || wait <= 0) continue;
    const name = s.doers[s.work[i + 3]], k = name.toLowerCase();
    if (k) {
      if (!doers.has(k)) doers.set(k, { name, count: 0, depts: new Set(), hits: [] });
      const d = doers.get(k); d.count++; s.depts.forEach((x) => d.depts.add(x)); d.hits.push([s, i, wait]);
    }
    if (wait >= days) {
      const id = `${s.dept}|${String(s.hod || "").toLowerCase()}`, h = heads.get(id) || heads.set(id, { dept: s.dept, depts: s.depts, name: s.hod || "", count: 0, who: new Map() }).get(id);
      h.count++;
      const w = h.who.get(k) || h.who.set(k, { name: name || "No doer name", system: s.name, count: 0, oldest: 0 }).get(k);
      w.count++; if (wait > w.oldest) { w.oldest = wait; w.system = s.name; }
    }
  }
  const top = (hits) => hits.sort((a, b) => b[2] - a[2]).slice(0, show).map(([s, i, wait]) => ({ system: s.name, stage: s.stages[s.work[i + 2]].name, planned: toIso(s.work[i]), days: wait }));
  return {
    doers: [...doers.values()].map((d) => ({ name: d.name, count: d.count, depts: [...d.depts, ...Object.keys(people).filter((x) => people[x].includes(nameKey(d.name)))], jobs: top(d.hits) })).sort((a, b) => b.count - a.count),
    heads: [...heads.values()].map((h) => ({ dept: h.dept, depts: h.depts, name: h.name, count: h.count, who: [...h.who.values()].sort((a, b) => b.count - a.count) })).sort((a, b) => b.count - a.count),
  };
}
