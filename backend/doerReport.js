// POST /getDoerReport { name, from, to } -> { ok, sheets, total, url }: the work of one doer, sheet by sheet.
// The same sums as the TASK COUNT tab of the doer's own sheet, but for any dates (YYYY-MM-DD, both days included).
// They come from its "Performance-Daily" tab: one row per day, one group of columns per sheet. Read-only.
import { google } from "googleapis";
import { googleAuth } from "./sheetSync.js";
import { scoreOf } from "./kpi.js";

const CACHE_MS = 5 * 60_000, KEEP = 100;
const COUNTS = ["planned", "actual", "late", "onTime", "pending"]; // in this order in every group
const FIRST = 2, STEP = 7; // group 1 is the total (column C); the next ones start every 7 columns

const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim().replace(/^"\s*(.*?)\s*"$/, "$1").replaceAll('"', "");
const serial = (day) => (/^\d{4}-\d{2}-\d{2}$/.test(day || "") ? Date.parse(day) / 864e5 + 25569 : NaN);

// -> [{ name, days: [[day, planned, actual, late, onTime, pending, broken]] }], only days with something in them
export function parseDaily(rows) {
  const h = rows.slice(0, 10).findIndex((r) => /planned/i.test(r[FIRST])); // not by "From": one sheet has something else there
  if (h < 0) throw Object.assign(new Error("no heading row in Performance-Daily"), { say: "The Performance-Daily tab of this doer has a different layout." });
  const heads = rows[h], titles = rows[h - 1] || [], groups = [];
  for (let c = FIRST + 1; c < Math.max(heads.length, titles.length); c++) {
    // Some groups have a title but no column names, and some the other way round.
    const planned = /planned/i.test(heads[c]), name = clean(titles[c]);
    if (!planned && !(name && (c - FIRST) % STEP === 0)) continue;
    const days = [];
    for (const r of rows.slice(h + 1)) {
      if (typeof r[0] !== "number") continue;
      const cells = COUNTS.map((_, i) => r[c + i]), n = cells.map((v) => Number(v) || 0), broken = cells.some((v) => /^#/.test(v));
      if (broken || n.some(Boolean)) days.push([Math.floor(r[0]), ...n, broken]);
    }
    if (name || days.length) groups.push({ name, days });
  }
  return groups;
}

export function report(groups, from, to) {
  const a = serial(from), b = serial(to), total = { planned: 0, actual: 0, late: 0, onTime: 0, pending: 0 };
  const sheets = groups.map(({ name, days }) => {
    const s = { name, planned: 0, actual: 0, late: 0, onTime: 0, pending: 0, broken: false };
    for (const [day, ...n] of days) {
      if (day < a || day > b) continue; // no date given: NaN, so nothing is left out
      COUNTS.forEach((k, i) => { s[k] += n[i]; total[k] += n[i]; });
      s.broken ||= n[5];
    }
    return { ...s, score: scoreOf(s) };
  });
  return { sheets, total: { ...total, score: scoreOf(total) } };
}

let api;
const readDaily = async (id) => {
  api ||= google.sheets({ version: "v4", auth: googleAuth() });
  return (await api.spreadsheets.values.get({ spreadsheetId: id, range: "Performance-Daily!A1:ZZ", valueRenderOption: "UNFORMATTED_VALUE" }, { timeout: 25_000 })).data.values || [];
};

const why = (e) => {
  const code = Number(e.code || e.status);
  if (e.say) return e.say;
  if (code === 403 || code === 404) return "This doer's sheet is not shared with the dashboard's Google account.";
  if (code === 429) return "Google is busy right now. Try again in a minute.";
  if (code === 400) return "This doer's sheet has no Performance-Daily tab.";
  return "The doer's sheet could not be read. Try again.";
};

// isDoer(name): is it a name on the dashboard; findLink(name) -> the link of the doer's sheet
export function createDoerReports({ isDoer, findLink, read = readDaily, now = Date.now }) {
  const cache = new Map(), running = new Map(); // by name
  async function load(name) {
    const url = await findLink(name), id = /\/spreadsheets\/d\/([\w-]{20,})/.exec(url || "")?.[1];
    if (!id) throw Object.assign(new Error("no link"), { say: "No sheet is linked to this name in the EMPLOYEE LIST tab." });
    const entry = { url, groups: parseDaily(await read(id)), at: now() };
    cache.delete(name); cache.set(name, entry);
    if (cache.size > KEEP) cache.delete(cache.keys().next().value);
    return entry;
  }
  return async ({ name, from, to } = {}) => {
    if (typeof name !== "string" || !isDoer(name)) return { ok: false, error: "This name is not on the dashboard." };
    let entry = cache.get(name), stale = false;
    if (!entry || now() - entry.at > CACHE_MS) {
      if (!running.has(name)) running.set(name, load(name).finally(() => running.delete(name)));
      try { entry = await running.get(name); } catch (e) {
        console.error("getDoerReport:", e.message);
        if (!entry) return { ok: false, error: why(e) };
        stale = true;
      }
    }
    return { ok: true, url: entry.url, readAt: new Date(entry.at).toISOString(), ...(stale && { stale }), ...report(entry.groups, from, to) };
  };
}

export default function registerDoerReportRoutes(app, { guard, mayName, ...options }) {
  const get = createDoerReports(options);
  app.post("/getDoerReport", guard, async (req, res) => {
    if (!await mayName(req.user, req.body?.name)) return res.status(403).json({ ok: false, error: "You are not allowed to see the work of this person." });
    res.json(await get(req.body));
  });
}
