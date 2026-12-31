// The numbers of the FMS pages, added up from what POST /fms/call "period" sends (backend/fms/stats.js).
// line: [planned, on time, late, pending, late now, delay days together, delayed jobs, longest open wait in days, its row, its stage]
export const PAGES = [
  ["fms-dash", "Dashboard"], ["fms-systems", "Systems"], ["fms-bysystem", "System-wise"], ["fms-bydoer", "Doer-wise"], ["fms-score", "Score"], ["fms-weak", "Weak spots"],
  ["fms-remind", "Reminders"], ["fms-doers", "Doers"], ["fms-week", "Weekly report"], ["fms-ask", "Ask FMS"], ["fms-check", "Accuracy check"],
];
export const NO_NAME = "No doer name";
export const MIN_JOBS = 5; // fewer planned jobs say too little to rank somebody

export const score = (l) => (l?.[0] ? ((l[1] + l[2] / 2) / l[0] - 1) * 100 : null);
export const level = (s) => (s == null ? "" : s >= -10 ? "Good" : s >= -25 ? "Watch" : "Poor");
export const two = (n) => (n == null ? "–" : (Math.abs(n) < 0.005 ? 0 : n).toFixed(2));
export const delayOf = (l) => (l[6] ? l[5] / l[6] : null);
export const keyOf = (name) => String(name ?? "").replace(/\s+/g, " ").trim().toLowerCase().replace(/[.$\0]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
export const day = (iso) => (iso ? iso.split("-").reverse().join("/") : "–");
export const plural = (n, word) => `${n.toLocaleString("en-IN")} ${word}${n === 1 ? "" : "s"}`;

const iso = (ms) => new Date(ms).toISOString().slice(0, 10), DAY = 86400_000;
export const todayIst = (now = Date.now()) => iso(now + 5.5 * 3600_000);
export const shift = (d, n) => iso(Date.parse(d) + n * DAY);
export const monday = (d) => shift(d, -((new Date(d).getUTCDay() + 6) % 7));
export const PERIODS = [["month", "This month"], ["week", "Last week"], ["4", "Last 4 weeks"], ["8", "Last 8 weeks"], ["own", "Choose dates"]];
export function datesOf(kind, today) {
  const yesterday = shift(today, -1), first = monday(today);
  if (kind === "month") return [`${yesterday.slice(0, 7)}-01`, yesterday];
  return [shift(first, -7 * (kind === "week" ? 1 : Number(kind))), shift(first, -1)];
}

const clean = (s) => s.replace(/\s+/g, " ").trim();
export const inDept = (data, s, dept) => !dept || (data.people[dept] ? s.doers.some((n) => data.people[dept].includes(clean(n.toLowerCase()))) : s.depts.includes(dept));
const empty = (key, name) => ({ key, name, line: [0, 0, 0, 0, 0, 0, 0], prev: [0, 0, 0, 0], worst: null, systems: new Set(), depts: new Set() });
function add(row, info, line, stage) {
  for (let i = 0; i < 7; i++) row.line[i] += line[i];
  if (line[7] > (row.worst?.days || 0)) row.worst = { days: line[7], row: line[8], stage: info.stages[stage ?? line[9]], system: info.name, id: info.id };
  row.systems.add(info.name); row.depts.add(info.dept);
}
// by: "dept" | "system" | "doer" | "stage" | "stageDoer". pick: { dept, system, doer } leaves the rest out.
export function rowsOf(data, by, pick = {}) {
  const map = new Map(), team = data.people?.[pick.dept], one = pick.doer?.toLowerCase();
  const want = one == null && !team ? null : (key) => (one == null || key === one) && (!team || team.includes(clean(key)));
  const row = (key, make) => { if (!map.has(key)) map.set(key, { ...empty(key, ""), ...make() }); return map.get(key); };
  data.info.forEach((s, n) => {
    if ((pick.dept && !team && !s.depts.includes(pick.dept)) || (pick.system && s.id !== pick.system)) return;
    if (by === "dept") return;
    const d = data.systems[n], whole = by === "system";
    if (whole && want == null) {
      if (!s.has) return;
      const r = row(s.id, () => ({ name: s.name, dept: s.dept, system: s.id, info: s }));
      add(r, s, [...d.line.slice(0, 7), 0], 0);
      d.prev.forEach((v, i) => { r.prev[i] += v; });
      for (const [stage, , l] of d.cells) if (l[7] > (r.worst?.days || 0)) r.worst = { days: l[7], row: l[8], stage: s.stages[stage], system: s.name, id: s.id };
      return;
    }
    const at = (stage, doer) => {
      const name = s.doers[doer] || "", key = name.toLowerCase();
      if (want && !want(key)) return null;
      if (by === "doer") return [key, () => ({ name: name || NO_NAME, doer: name })];
      if (by === "system") return [s.id, () => ({ name: s.name, dept: s.dept, system: s.id, info: s })];
      if (by === "stage") return [`${s.id}|${stage}`, () => ({ name: s.stages[stage].name, stage, system: s.id, info: s })];
      return [`${s.id}|${key}|${stage}`, () => ({ name: name || NO_NAME, doer: name, stage, stageName: s.stages[stage].name, system: s.id, info: s })];
    };
    for (const [stage, doer, l] of d.cells) { const k = at(stage, doer); if (k) add(row(...k), s, l, stage); }
    for (const [stage, doer, l] of d.prevCells) { const k = at(stage, doer), r = k && map.get(k[0]); if (r) l.forEach((v, i) => { r.prev[i] += v; }); }
  });
  if (by === "dept") for (const dept of data.depts.filter((x) => !pick.dept || x === pick.dept)) { // a department is the sum of its systems, or of its people's work
    const parts = rowsOf(data, "system", { dept }), r = row(dept, () => ({ name: dept, dept, byPeople: !!data.people[dept] })), sum = total(parts);
    r.line = sum.line; r.prev = sum.prev;
    for (const p of parts) { p.systems.forEach((x) => r.systems.add(x)); if (p.worst && p.worst.days > (r.worst?.days || 0)) r.worst = p.worst; }
  }
  return [...map.values()].map((r) => { const s = score(r.line), p = score(r.prev); return { ...r, score: s, change: s == null || p == null ? null : s - p }; });
}
export const lowest = (a, b) => (a.score ?? 1) - (b.score ?? 1) || b.line[0] - a.line[0] || a.name.localeCompare(b.name);
export const total = (rows) => { const t = { line: [0, 0, 0, 0, 0, 0, 0], prev: [0, 0, 0, 0] }; for (const r of rows) { for (let i = 0; i < 7; i++) t.line[i] += r.line[i]; r.prev.forEach((v, i) => { t.prev[i] += v; }); } const s = score(t.line), p = score(t.prev); return { ...t, score: s, change: s == null || p == null ? null : s - p }; };

// The Score page: one row for every department, system or doer, one score for every week.
export function weekRows(data, period, by, dept) {
  const map = new Map(), { info, people } = period, team = people[dept];
  data.systems.forEach((s, n) => {
    const i = info[n];
    if (!i?.has || !inDept(period, i, dept)) return;
    const put = (key, name, lines) => { const r = map.get(key) || map.set(key, { key, name, dept: i.dept, lines: data.weeks.map(() => [0, 0, 0, 0]) }).get(key); lines.forEach((l, w) => l.forEach((v, c) => { r.lines[w][c] += v; })); };
    const of = (names) => s.doers.filter(([d]) => names.includes(clean((i.doers[d] || "").toLowerCase()))), sum = (list) => list.reduce((a, [, lines]) => a.map((l, w) => l.map((v, c) => v + lines[w][c])), data.weeks.map(() => [0, 0, 0, 0]));
    if (by === "doer") for (const [d, lines] of team ? of(team) : s.doers) put((i.doers[d] || "").toLowerCase(), i.doers[d] || NO_NAME, lines);
    else if (by === "system") put(i.id, i.name, team ? sum(of(team)) : s.lines);
    else {
      if (!team) for (const d of i.depts) if (!dept || d === dept) put(d, d, s.lines);
      for (const [d, names] of Object.entries(people)) if (!dept || d === dept) put(d, d, sum(of(names)));
    }
  });
  return [...map.values()].filter((r) => r.lines.some((l) => l[0])).map((r) => ({ ...r, scores: r.lines.map(score), all: score(r.lines.reduce((a, l) => a.map((v, c) => v + l[c]), [0, 0, 0, 0])) }));
}
// The sheet's own score tab
export const ownScore = (o) => (o.planned ? ((o.onTime + (o.done - o.onTime) / 2) / o.planned - 1) * 100 : null);

export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, k) => (k in values ? String(values[k]) : all));
export const waLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
