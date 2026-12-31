// Reads the parts of a system's spreadsheet that the FMS pages need. Nothing here talks to Google.
//   Data Feeder tab, columns J:K  -> planned and actual day of every job: the numbers the sheet's own score is made of.
//   Work tabs (FMS, Master, ...)  -> the same jobs with their stage and doer.
import { letter } from "../work/layout.js";

const tidy = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
export const FEEDER = /^(data feeder|system score)$/i;
const PRIVATE = /pass ?word|^pass$/i; // never opened
const NO_WORK = /copy|back ?-?up|^back-|^bkp|^old |^print$|only print|archive|ghmc|for pc|^sheet ?\d+$/i;
const PLAN = /(^|[_\s])plan(ned)?([_\s]|$)/i, ACTUAL = /(^|[_\s])actual([_\s]|$)|^completed?$/i, LABEL_NO = /delay|status|remark|%|qty|quantity|cost/i;

/* A day is a whole Google day number (25569 = 01/01/1970). */
export function day(v) {
  if (typeof v === "number") return v >= 36526 && v < 73051 ? Math.floor(v) : null; // years 2000 to 2099
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](20\d\d)(?!\d)/.exec(tidy(v));
  return m && +m[2] <= 12 && +m[1] <= 31 ? Date.UTC(+m[3], m[2] - 1, +m[1]) / 86400000 + 25569 : null;
}

// `first` = A1:K5 of the feeder, `rows` = its J:K from row 8.
export function readFeeder(first, rows) {
  const jobs = [];
  for (const r of rows) {
    const planned = day(r[0]);
    if (planned != null) jobs.push(planned, day(r[1]) ?? 0);
  }
  const iso = (v) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(tidy(v)); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 86400000 + 25569 : day(v); };
  const num = (v) => (tidy(v) !== "" && Number.isFinite(Number(v)) ? Number(v) : null), top = first || [];
  const start = iso(top[0]?.[2]), end = iso(top[0]?.[3]), own = { planned: num(top[3]?.[5]), done: num(top[3]?.[6]), onTime: num(top[4]?.[6]) };
  return { jobs, own: start > 40000 && end >= start && own.planned != null ? { start, end, ...own } : null };
}

// `top` = the first rows of a tab as shown. Null when it has no jobs with a planned and an actual day.
export function findWork(title, top) {
  if (PRIVATE.test(title.trim()) || FEEDER.test(title.trim()) || NO_WORK.test(title.trim())) return null;
  let head = -1, most = 0;
  top.forEach((row, i) => {
    const cells = row.map(tidy), n = cells.filter((c) => c.length < 60 && ACTUAL.test(c) && !LABEL_NO.test(c)).length;
    if (n > most) { head = i; most = n; }
  });
  if (head < 0) return null;
  const labels = top[head].map(tidy), isPlan = (l) => l.length < 60 && PLAN.test(l) && !LABEL_NO.test(l), isActual = (l) => l.length < 60 && ACTUAL.test(l) && !LABEL_NO.test(l);
  const checklist = /^(task ?id|id)$/i.test(labels[3] || "") || labels.some((l) => /^task ?id$/i.test(l));
  const starts = [];
  labels.forEach((l, i) => { if (isPlan(l) || (i && !l && isActual(labels[i + 1] || "") && !starts.some((s) => i - s < 2))) starts.push(i); }); // some sheets leave "Planned" empty
  if (!starts.length || !starts[0]) return null;
  const rowOf = (re) => top.findIndex((r, i) => i < head && re.test(tidy(r[0])));
  const who = rowOf(/^who$/i), when = rowOf(/^when$/i), how = rowOf(/^how$/i), what = rowOf(/^what$/i) >= 0 ? rowOf(/^what$/i) : who > 0 ? who - 1 : -1;
  const stages = starts.flatMap((planned, n) => {
    const before = n ? starts[n - 1] : -1, end = (starts[n + 1] ?? Math.max(labels.length, planned + 6)) - 1;
    let actual = -1;
    for (let c = planned + 1; c <= Math.min(end, planned + 8) && actual < 0; c++) if (isActual(labels[c] || "")) actual = c;
    if (actual < 0 && end > planned && !labels[planned + 1]) actual = planned + 1; // an empty heading next to Planned
    if (actual < 0) return [];
    const from = planned - 1 > before && !labels[planned - 1] ? planned - 1 : planned;
    const cell = (r) => { if (r >= 0) for (let c = from; c <= end; c++) { const v = tidy(top[r][c]); if (v && !/^(what|who|how|when|:)$/i.test(v)) return v.slice(0, 300); } return ""; };
    let status = -1; for (let c = planned + 1; c <= end && status < 0; c++) if (/status|yes ?\/ ?no|^done$|action$/i.test(labels[c] || "")) status = c;
    return [{ planned, actual, status, what: cell(what), who: cell(who), how: cell(how), when: cell(when) }];
  });
  if (!stages.length) return null;
  const base = starts[0], find = (re) => labels.findIndex((l, i) => i < base && re.test(l) && !/remark|mail|phone/i.test(l));
  let doer = find(/^(name|doer|doer name|person name)$/i);
  if (doer < 0 && checklist) doer = 0; // checklists have the doer first, sometimes without a heading
  return { title, headRow: head + 1, checklist, stages, doer, accountable: find(/accountable|accuntable|responsible person/i), master: find(/^master( name)?$/i), allotted: find(/doer|assign|allot/i) };
}

// The columns to read, as [column, ...]: small parts, so big sheets stay quick.
export const columnsOf = (w) => [...new Set([w.doer, w.accountable, w.master, w.allotted, ...w.stages.flatMap((s) => [s.planned, s.actual])].filter((c) => c >= 0))].sort((a, b) => a - b);
export const rangesOf = (w) => columnsOf(w).map((c) => `'${w.title.replace(/'/g, "''")}'!${letter(c)}${w.headRow + 1}:${letter(c)}`);

const SPELL = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// Whose job it is: the doer column, or the person of the "Who" row. "Accountable Person" and "Master" stand for a column of the row.
function doerOf(w, stage, get, row) {
  if (w.doer >= 0) return tidy(get(w.doer, row));
  const from = (c) => (c >= 0 ? tidy(get(c, row)) : "");
  if (/accountable|responsible/i.test(stage.who)) return from(w.accountable) || stage.who;
  if (/^master( name)?$/i.test(stage.who)) return from(w.master) || stage.who;
  if (/^doer$/i.test(stage.who)) return from(w.allotted) || stage.who;
  return stage.who || from(w.accountable);
}

// columns: Map(column -> values from the row under the heading). Adds to `out`: jobs = [planned, actual, stage, doer, row, ...]
export function readWork(w, columns, out, doers) {
  const get = (c, r) => columns.get(c)?.[r] ?? "";
  w.stages.forEach((s) => {
    const n = out.stages.length, P = columns.get(s.planned) || [];
    out.stages.push({ tab: w.title, no: w.stages.indexOf(s) + 1, of: w.stages.length, checklist: w.checklist, name: s.what || (w.checklist ? "Checklist work" : `Stage ${w.stages.indexOf(s) + 1}`), who: s.who, how: s.how, when: s.when, planned: letter(s.planned), actual: letter(s.actual), status: s.status >= 0 ? letter(s.status) : "" });
    P.forEach((v, r) => {
      const planned = day(v);
      if (planned == null) return;
      let name = doerOf(w, s, get, r).slice(0, 80);
      if (/^#|^[-–.]*$/.test(name)) name = "";
      const k = SPELL(name);
      if (!doers.has(k)) { doers.set(k, out.doers.length); out.doers.push(name); }
      out.jobs.push(planned, day(get(s.actual, r)) ?? 0, n, doers.get(k), w.headRow + 1 + r);
    });
  });
}

// Keeps only the work the sheet's own score counts: most of a stage's jobs must be in the feeder too. Some feeders take
// only a few doers of a stage; then each doer is looked at alone.
export function keepCounted(work, feeder) {
  const left = new Map(), W = 5, J = work.jobs, share = new Map();
  for (let i = 0; i < feeder.length; i += 2) { const k = feeder[i] * 100000 + feeder[i + 1]; left.set(k, (left.get(k) || 0) + 1); }
  const look = (group, pool) => { // group(i) -> which counter job i belongs to
    const all = new Map(), hit = new Map();
    for (let i = 0; i < J.length; i += W) {
      const g = group(i), k = J[i] * 100000 + J[i + 1], n = pool.get(k) || 0;
      if (g == null) continue;
      all.set(g, (all.get(g) || 0) + 1);
      if (n) { hit.set(g, (hit.get(g) || 0) + 1); pool.set(k, n - 1); }
    }
    for (const [g, n] of all) share.set(g, (hit.get(g) || 0) / n);
  };
  look((i) => J[i + 2], new Map(left));
  const good = work.stages.map((_, s) => (share.get(s) || 0) >= 0.5), who = (i) => `${J[i + 2]}|${J[i + 3]}`;
  if (!good.some(Boolean)) look((i) => who(i), new Map(left));
  const keep = (i) => good[J[i + 2]] || (share.get(who(i)) || 0) >= 0.9, jobs = [], used = new Set();
  for (let i = 0; i < J.length; i += W) if (keep(i)) { used.add(J[i + 2]); for (let c = 0; c < W; c++) jobs.push(J[i + c]); }
  work.stages.forEach((s, i) => { s.counted = used.has(i); });
  work.jobs = jobs;
  return work;
}
