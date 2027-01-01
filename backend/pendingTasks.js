// POST /getPendingTasks { name, from, to } -> { ok, total, tasks, groups, url }: the single jobs behind "Pending" of one doer.
// The doer's own sheet decides what is pending, with the formulas of its "Performance-Daily" tab: each group of columns there
// counts Plan and Actual dates of the "Feeder Sheet" tab. The name of a task and its row come from the sheet the Feeder Sheet
// is filled from (its "DataJobs" tab says which one). Read-only.
import { google } from "googleapis";
import { googleAuth } from "./sheetSync.js";
import { createLimiter } from "./assistant/route.js";
import { addressOf } from "./users.js";
import { letter } from "./work/layout.js";

const CACHE_MS = 5 * 60_000, KEEP = 100, SHOW = 300, DONORS = 10, STEP = 7;
const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim().replace(/^"\s*(.*?)\s*"$/, "$1").replaceAll('"', "");
const index = (col) => [...col.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const serial = (day) => (/^\d{4}-\d{2}-\d{2}$/.test(day || "") ? Date.parse(day) / 864e5 + 25569 : null);
const iso = (n) => new Date((n - 25569) * 864e5).toISOString().slice(0, 10);
const quote = (t) => `'${t.replace(/'/g, "''")}'`;
const todayOf = (now) => Math.floor((now + 5.5 * 3600_000) / 864e5) + 25569; // in India

/* ---- COUNTIFS of the Performance-Daily tab ---- */
// -> [[column, operator, "day" | number | text]], or null when the cell is something else
export function readCountifs(f) {
  const m = /^=\s*COUNTIFS\(([\s\S]*)\)\s*$/i.exec(String(f ?? ""));
  if (!m) return null;
  const out = [], rest = m[1].replace(/'Feeder Sheet'!\$?([A-Z]{1,3})\$?\d*:\$?\1\$?\d*\s*,\s*(?:"([<>=]*)"\s*&\s*(?:\$?[AB]\$?\d+|(\d+))|"([^"]*)"|(\d+))\s*,?\s*/gi, (all, col, op, n, text, plain) => {
    out.push([index(col), op || "=", n != null ? Number(n) : plain != null ? Number(plain) : text != null ? text : "day"]);
    return "";
  });
  return rest.trim() || !out.length ? null : out;
}
const meets = (v, op, want) => {
  if (typeof want === "string") return String(v ?? "").trim().toLowerCase() === want.trim().toLowerCase();
  if (typeof v !== "number") return false; // a blank or a word is never more or less than a date
  return op === ">" ? v > want : op === "<" ? v < want : op === ">=" ? v >= want : op === "<=" ? v <= want : op === "<>" ? v !== want : v === want;
};
// Is this row done, for a job planned on `day`? get(column) -> the cell.
const isDone = (g, get, day) => [g.late, g.onTime].some((rules) => rules.every(([c, op, want]) => c === g.plan || meets(get(c), op, want === "day" ? day : want)));

// The groups of the tab: [{ name, plan, late, onTime }]; `plan` is null when its formula cannot be followed.
export function readGroups(rows) {
  const h = rows.slice(0, 10).findIndex((r) => /planned/i.test(r[2]));
  if (h < 0) throw Object.assign(new Error("no heading row in Performance-Daily"), { say: "The Performance-Daily tab of this doer has a different layout." });
  const heads = rows[h], titles = rows[h - 1] || [], first = rows.slice(h + 1).find((r) => r.some((c) => /COUNTIFS/i.test(c))) || [], out = [];
  for (let c = 3; c < Math.max(heads.length, titles.length); c++) {
    const name = clean(titles[c]);
    if (!/planned/i.test(heads[c]) && !(name && (c - 2) % STEP === 0)) continue;
    const planned = readCountifs(first[c]), late = readCountifs(first[c + 2]), onTime = readCountifs(first[c + 3]);
    const ok = planned && late && onTime && planned.every(([col]) => col === planned[0][0]);
    if (ok || name) out.push({ name, plan: ok ? planned[0][0] : null, late, onTime });
  }
  return out;
}

/* ---- DataJobs: where the Feeder Sheet comes from ---- */
export function readJobs(rows) {
  const h = rows.findIndex((r) => r.some((c) => /donor sheet name/i.test(c)));
  if (h < 0) return [];
  const at = (re) => rows[h].findIndex((c) => re.test(c)), C = { url: at(/^donor sheet range/i), tab: at(/^donor sheet name/i), all: at(/^donor all range/i), cols: at(/^col transfer/i), filter: at(/^donor filter/i), to: at(/^receiver range/i) };
  return rows.slice(h + 1).flatMap((r) => {
    const id = /\/d\/([\w-]{20,})/.exec(r[C.url])?.[1], to = /^\s*([A-Z]{1,3})\d*/i.exec(r[C.to])?.[1], tab = String(r[C.tab] ?? "").trim();
    const cols = String(r[C.cols] ?? "").split(",").map((c) => c.trim()).filter(Boolean);
    if (!id || !to || !tab || /pass/i.test(tab) || !cols.every((c) => /^[A-Z]{1,3}$/i.test(c))) return [];
    return [{ id, tab, gid: /[#&?]gid=(\d+)/.exec(r[C.url])?.[1] || "", first: Number(/\d+/.exec(r[C.all])?.[0]) || 2, cols: cols.map(index), to: index(to), filter: readFilter(r[C.filter]) }];
  });
}
// "A='Asha' OR A='Ravi'" -> [[[column, operator, text]]], any of / all of; null when it cannot be read.
export function readFilter(text) {
  const s = String(text ?? "").trim();
  if (!s) return [[]];
  const any = s.split(/\s+OR\s+/i).map((part) => part.split(/\s+AND\s+/i).map((term) => {
    const m = /^\(?\s*([A-Z]{1,3})\s*(!=|<>|>=|<=|=|>|<)\s*(.*?)\s*\)?$/i.exec(term.trim());
    return m && [index(m[1]), m[2] === "<>" ? "!=" : m[2], m[3].replace(/^['"]+|['"]+$/g, "").trim().toLowerCase()];
  }));
  return any.flat().every(Boolean) ? any : null;
}
// The Feeder Sheet often works on a clean copy: K3 = IF(H3="","",DATE(YEAR(H3),…)). -> Map(copy column -> its own column)
export function readCopies(rows) {
  const out = new Map();
  for (const r of rows) r.forEach((f, c) => {
    if (out.has(c) || !/^=/.test(String(f))) return;
    const from = new Set([...String(f).replace(/"[^"]*"/g, "").matchAll(/\$?\b([A-Z]{1,3})\$?\d+\b/gi)].map((m) => index(m[1])));
    if (from.size === 1) out.set(c, [...from][0]);
  });
  return out;
}
const passes = (filter, get) => filter.some((all) => all.every(([c, op, want]) => {
  const v = get(c), s = String(v ?? "").trim().toLowerCase();
  if (op === "=") return s === want;
  if (op === "!=") return s !== want;
  const a = Number(v), b = Number(want);
  return s !== "" && (op === ">" ? a > b : op === "<" ? a < b : op === ">=" ? a >= b : a <= b);
}));

const asDay = (v) => { // the source may hold a time with the date, or a date as text
  if (typeof v === "number") return Math.floor(v);
  const s = String(v ?? "").trim(), a = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s), b = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(s);
  const ms = a ? Date.UTC(a[1], a[2] - 1, a[3]) : b ? Date.UTC(b[3], b[2] - 1, b[1]) : NaN;
  return Number.isNaN(ms) ? v : ms / 864e5 + 25569;
};
const TASK = /^(tasks?$|kya help chahiye|description|क्या काम है)/i;

export function createPendingTasks({ isDoer, findLink, values, now = Date.now, log = console }) {
  const cache = new Map(), running = new Map(), heads = new Map(); // heads: the first rows of a source hardly change, and Google allows few reads

  // The open rows of one source, by plan day: Map(day -> [{ task, row }])
  async function source(job, g, own) {
    const from = (c) => { const k = own(c) - job.to; return k >= 0 && k < job.cols.length ? job.cols[k] : null; };
    const used = [g.plan, ...[...g.late, ...g.onTime].map(([c]) => c)], byFeeder = new Map(used.map((c) => [c, from(c)]));
    if (!job.filter || [...byFeeder.values()].includes(null)) return null;
    const top = Math.max(1, job.first), at = `${job.id}|${job.tab}|${top}`;
    if (!heads.has(at)) heads.set(at, (await values(job.id, [`${quote(job.tab)}!A1:Z${top}`]))[0] || []);
    const head = heads.get(at);
    const task = head.map((r) => r.findIndex((c) => TASK.test(clean(c)))).filter((i) => i >= 0).at(-1) ?? null;
    const shared = head.some((r) => r.some((c) => /^freq/i.test(clean(c)))); // a checklist: its tasks are in the chat for everybody too
    const need = [...new Set([...byFeeder.values(), ...job.filter.flat().map(([c]) => c), ...(task == null ? [] : [task])])];
    const got = new Map((await values(job.id, need.map((c) => `${quote(job.tab)}!${letter(c)}${top}:${letter(c)}`))).map((v, i) => [need[i], v]));
    const plan = byFeeder.get(g.plan), open = new Map();
    for (let i = 0; i < got.get(plan).length; i++) {
      const get = (c) => got.get(c)[i]?.[0], day = asDay(get(plan));
      if (typeof day !== "number" || !passes(job.filter, get) || isDone(g, (c) => asDay(get(byFeeder.get(c))), day)) continue;
      if (!open.has(day)) open.set(day, []);
      open.get(day).push({ open: shared, task: task == null ? "" : clean(get(task)).slice(0, 300), row: top + i, url: `https://docs.google.com/spreadsheets/d/${job.id}/edit#gid=${job.gid}&range=${letter(plan)}${top + i}` });
    }
    return open;
  }

  async function load(name, a, b) {
    const url = await findLink(name), id = /\/spreadsheets\/d\/([\w-]{20,})/.exec(url || "")?.[1];
    if (!id) throw Object.assign(new Error("no link"), { say: "No sheet is linked to this name in the EMPLOYEE LIST tab." });
    const [[perf, third], jobs] = await Promise.all([values(id, ["Performance-Daily!A1:ZZ12", "Feeder Sheet!A3:ZZ4"], "FORMULA"), values(id, ["DataJobs!A1:P200"]).then(([r]) => readJobs(r), () => [])]); // some doers have no DataJobs tab
    const copies = readCopies(third), own = (c) => copies.get(c) ?? c;
    const all = readGroups(perf), groups = all.filter((g) => g.plan != null), unread = all.filter((g) => g.plan == null).map((g) => g.name);
    const cols = [...new Set(groups.flatMap((g) => [g.plan, ...[...g.late, ...g.onTime].map(([c]) => c)]))];
    const got = new Map((cols.length ? await values(id, cols.map((c) => `Feeder Sheet!${letter(c)}1:${letter(c)}`)) : []).map((v, i) => [cols[i], v]));
    for (const g of groups) {
      g.days = [];
      got.get(g.plan).forEach(([day], i) => {
        if (typeof day !== "number" || day % 1 || day > b || (a != null && day < a)) return; // the sheet counts whole days only
        if (!isDone(g, (c) => got.get(c)[i]?.[0], day)) g.days.push(day);
      });
    }
    const open = groups.filter((g) => g.days.length).sort((x, y) => y.days.length - x.days.length);
    const jobOf = (g) => jobs.find((j) => own(g.plan) >= j.to && own(g.plan) < j.to + j.cols.length);
    let busy = false; // Google had no time for a source: names are missing now, so the answer is not kept
    const queue = open.slice(0, DONORS).filter(jobOf);
    await Promise.all([0, 1, 2, 3].map(async () => { for (let g; (g = queue.shift());) await source(jobOf(g), g, own).then((m) => { g.source = m; }, (e) => { busy ||= Number(e.code || e.status) === 429; log.error("getPendingTasks, source:", e.message); }); }));
    const today = todayOf(now()), tasks = open.flatMap((g) => g.days.map((day) => {
      const hit = g.source?.get(day)?.shift(), j = jobOf(g);
      return { system: g.name || "(no name in the sheet)", task: hit?.task || "", ...(hit?.task && !hit.open && { hidden: true }), planned: iso(day), days: Math.max(0, today - day), url: hit?.url || (j ? `https://docs.google.com/spreadsheets/d/${j.id}/edit${j.gid ? `#gid=${j.gid}` : ""}` : ""), row: hit?.row || null };
    })).sort((x, y) => y.days - x.days || x.system.localeCompare(y.system));
    return { url, total: tasks.length, tasks: tasks.slice(0, SHOW), unread, ...(busy && { busy }), readAt: new Date(now()).toISOString() };
  }

  return async ({ name, from, to } = {}) => {
    if (typeof name !== "string" || !isDoer(name)) return { ok: false, error: "This name is not on the dashboard." };
    const a = serial(from), b = Math.min(serial(to) ?? Infinity, todayOf(now())), key = `${name}|${a}|${b}`, old = cache.get(key);
    if (old && now() - old.at < CACHE_MS) return { ok: true, ...old.data };
    if (!running.has(key)) running.set(key, load(name, a, b).finally(() => running.delete(key)));
    try {
      const data = await running.get(key);
      if (data.busy) return { ok: true, ...data };
      cache.delete(key); cache.set(key, { at: now(), data });
      if (cache.size > KEEP) cache.delete(cache.keys().next().value);
      return { ok: true, ...data };
    } catch (e) {
      log.error("getPendingTasks:", e.message);
      const code = Number(e.code || e.status);
      return { ok: false, error: e.say || (code === 403 || code === 404 ? "This doer's sheet is not shared with the dashboard's Google account." : code === 429 ? "Google is busy right now. Try again in a minute." : code === 400 ? "This doer's sheet has no Feeder Sheet tab, so its single tasks cannot be listed." : "The doer's sheet could not be read. Try again.") };
    }
  };
}

let api;
const readValues = async (id, ranges, valueRenderOption = "UNFORMATTED_VALUE") => {
  api ||= google.sheets({ version: "v4", auth: googleAuth() });
  return (await api.spreadsheets.values.batchGet({ spreadsheetId: id, ranges, valueRenderOption }, { timeout: 25_000 })).data.valueRanges.map((v) => v.values || []);
};

// The words of a delegation, a help ticket or a correction are only for people with a login; `hidden` then says so.
export const forGuest = (r) => (r.ok ? { ...r, tasks: r.tasks.map((x) => (x.hidden ? { ...x, task: "" } : x)) } : r);
const forUser = (r) => (r.ok ? { ...r, tasks: r.tasks.map(({ hidden, ...x }) => x) } : r);

export default function registerPendingTaskRoutes(app, { user, ...options }) {
  const get = createPendingTasks({ values: readValues, ...options }), callOk = createLimiter(20);
  app.post("/getPendingTasks", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!callOk(addressOf(req))) return res.status(429).json({ ok: false, error: "Too many requests right now. Try again in a minute." });
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1];
    const [who, data] = await Promise.all([token ? Promise.resolve(user(token)).catch(() => null) : null, get(req.body)]);
    res.json(who ? forUser(data) : forGuest(data));
  });
}
