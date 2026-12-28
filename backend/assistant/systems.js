// Live, read-only view of every FMS / checklist / system in the "System Details" tab of System Creation FMS.
// Numbers are the sheet's own; nothing is recalculated here.
import { google } from "googleapis";
import { googleAuth } from "../sheetSync.js";
import { DEPT_MAP, normDept } from "../departmentSystems.js";
import { config } from "./config.js";
import { GUIDE } from "./knowledge.js";
import { matchName } from "./functions.js";
import { PROCESSES, processForAi } from "./fmsProcess.js";

const SPREADSHEET_ID = "1vb3cFYqx3GYUDhJK7AZZF8Ty5HFlgcHH0XLZuFKmDuY";
const RANGE = "'System Details'!A1:BC";
const PERIOD_ROW = 3, HEADER_ROW = 5; // 0-based: rows 4 and 6 of the sheet
export const STATUSES = ["Roll out", "Alignment Stage", "Creation Stage", "Planned", "HOLD", "Closed"];
export const RUNNING = "Roll out";

const at = (letters) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
// field: [column, header that must be there]. A moved column stops the answer instead of giving a wrong one.
const COLS = {
  status: ["B", "current status"], score: ["C", "ranking"], name: ["D", "system name"], department: ["E", "department"], file: ["F", "system file name"],
  format: ["I", "format"], source: ["J", "data entry"], pc: ["L", "pc"], doers: ["M", "doer"], hod: ["N", "ps = hod"], owner: ["O", "owner = mdo"],
  scoring: ["AV", "system scoring status"], planned: ["AY", "total activities"], done: ["AZ", "activities done"], pending: ["BA", "activities not done"],
  onTime: ["BB", "activities done -on time"], late: ["BC", "work done - not on time"],
};
const NUMBERS = ["score", "planned", "done", "pending", "onTime", "late"];
const clean = (v) => String(v ?? "").replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim().replace(/^[;,]\s*|\s*[;,]$/g, "");
const number = (v) => { const s = String(v ?? "").replace(/,/g, "").trim(); return s && Number.isFinite(Number(s)) ? Number(s) : null; };

export function parseSystems(values) {
  const headers = (values[HEADER_ROW] || []).map((h) => clean(h).toLowerCase());
  for (const [col, title] of Object.values(COLS)) {
    if (!(headers[at(col)] || "").startsWith(title)) throw new Error(`System Details column ${col} is no longer "${title}"`);
  }
  const systems = [];
  for (const row of values.slice(HEADER_ROW + 1)) {
    const s = {};
    for (const [k, [col]] of Object.entries(COLS)) s[k] = NUMBERS.includes(k) ? number(row[at(col)]) : clean(row[at(col)]);
    s.name ||= s.file;
    if (!s.name) continue;
    s.status = STATUSES.find((x) => x.toLowerCase() === s.status.toLowerCase()) || s.status || "No status";
    if (!s.planned) s.score = null; // nothing planned: 0 would look like a perfect score
    systems.push(s);
  }
  if (!systems.length) throw new Error("System Details has no systems");
  const dates = values[PERIOD_ROW] || [];
  return { systems, period: `${clean(dates[at("AU")])} to ${clean(dates[at("AV")])}` };
}

async function readSheet() {
  const sheets = google.sheets({ version: "v4", auth: googleAuth() });
  const res = await sheets.spreadsheets.values.get({ spreadsheetId: SPREADSHEET_ID, range: RANGE }, { timeout: 15_000 });
  return res.data.values || [];
}

// Keeps the last good copy for a few minutes; if Google fails, the old copy is used and its time is shown.
export function createSystemsStore(read = readSheet) {
  let cache = null, running = null;
  return async function get() {
    if (cache && Date.now() - Date.parse(cache.readAt) < config.systemsCacheMs) return cache;
    running ||= read().then((v) => { cache = { ...parseSystems(v), readAt: new Date().toISOString() }; }).finally(() => { running = null; });
    try { await running; } catch (e) {
      console.error("[systems]", e.message);
      if (!cache) throw e;
    }
    return cache;
  };
}

/* ---------- finding systems ---------- */
const GENERIC = /\b(fms|systems?|checklists?|sheets?|ultimate|department|dept|v ?\d+( \d+)?)\b/g;
const norm = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const key = (s) => norm(s).replace(GENERIC, " ").replace(/\s+/g, " ").trim() || norm(s);

// -> { hit } or { choices } (several fit) or {} (none)
export function findSystem(input, systems) {
  const q = key(input);
  if (!q) return {};
  const words = q.split(" ");
  const names = (s) => [key(s.name), key(s.file)];
  const byName = systems.filter((s) => key(s.name) === q); // the system's own name counts before a file name
  const exact = byName.length ? byName : systems.filter((s) => names(s).includes(q));
  const part = systems.filter((s) => names(s).some((n) => { const t = n.split(" "); return words.every((w) => t.some((x) => x === w || (w.length > 2 && x.startsWith(w)))); }));
  // An exact name wins, unless it is a stopped system and a running one also fits.
  if (exact.length === 1 && (exact[0].status === RUNNING || !part.some((s) => s.status === RUNNING))) return { hit: exact[0], exact: true };
  if (part.length === 1) return { hit: part[0] };
  return part.length ? { choices: part.slice(0, 8) } : {};
}

// The one system whose full name (two words or more) is written in the question, or null.
export function namedInFull(question, systems) {
  const q = ` ${norm(question)} `;
  const hits = systems.map((s) => [s, norm(s.name)]).filter(([, n]) => n.includes(" ") && q.includes(` ${n} `)).sort((a, b) => b[1].length - a[1].length);
  return hits.length && hits[0][1] !== hits[1]?.[1] ? hits[0][0] : null;
}

// Sheet departments for a dashboard or sheet department name, e.g. "maintenance" -> Maintainance, Maintenance + Costing
export function findDepartments(input, systems) {
  const own = [...new Set(systems.map((s) => s.department).filter(Boolean))];
  const alias = { marketing: "MARKET & SALES", market: "MARKET & SALES", sales: "MARKET & SALES", accounts: "ACCOUNT", maintainance: "MAINTENANCE" };
  const q = alias[norm(input)] || input;
  const mapped = Object.entries(DEPT_MAP).find(([d]) => norm(d) === norm(q));
  const list = (mapped ? mapped[1] : own.filter((d) => norm(d) === norm(q))).map(normDept);
  return own.filter((d) => list.includes(normDept(d)));
}

const ROLES = { pc: "PC", hod: "HOD", owner: "Owner", doers: "Doer" };
export function rolesOf(system, person) {
  const words = norm(person).split(" ").filter(Boolean);
  if (!words.length) return [];
  return Object.keys(ROLES).filter((k) => {
    // each listed person separately, so words of two different people never count as one
    return system[k].split(/[,=+/]/).some((p) => { const t = norm(p).split(" "); return words.every((w) => t.some((x) => x === w || (w.length > 3 && x.startsWith(w)))); });
  }).map((k) => ROLES[k]);
}

const SORTS = {
  lowest_score: [(s) => s.score != null, (a, b) => a.score - b.score],
  highest_score: [(s) => s.score != null, (a, b) => b.score - a.score],
  most_pending: [(s) => s.pending > 0, (a, b) => b.pending - a.pending],
  most_late: [(s) => s.late > 0, (a, b) => b.late - a.late],
};

export function querySystems(data, a = {}) {
  const filters = [];
  let list = data.systems;
  if (a.department) {
    const d = findDepartments(a.department, data.systems);
    if (!d.length) return { notFound: "department", asked: a.department, suggestions: [...new Set(data.systems.map((s) => s.department).filter(Boolean))] };
    list = list.filter((s) => d.includes(s.department)); filters.push(`Department: ${d.join(", ")}`);
  }
  if (a.person) {
    list = list.map((s) => ({ ...s, role: rolesOf(s, a.person).join(", ") })).filter((s) => s.role);
    if (!list.length) return { notFound: "person", asked: a.person, suggestions: matchName(a.person, [...new Set(data.systems.map((s) => s.pc).filter(Boolean))]).suggestions || [] };
    filters.push(`Person: ${a.person}`);
  }
  if (a.format) { list = list.filter((s) => s.format.toLowerCase().includes(String(a.format).toLowerCase())); filters.push(`Format: ${a.format}`); }
  const counts = Object.fromEntries([...STATUSES, "No status"].map((st) => [st, list.filter((s) => s.status === st).length]).filter(([, n]) => n));
  if (a.status && a.status !== "all") { list = list.filter((s) => s.status === a.status); filters.push(`Status: ${a.status}`); }
  const matching = list.length;
  if (SORTS[a.sort]) { const [keep, by] = SORTS[a.sort]; list = list.filter(keep).sort((x, y) => by(x, y) || x.name.localeCompare(y.name)); }
  return { counts, matching, list, meta: metaOf(data, filters) };
}

export function metaOf(data, filters = []) {
  const time = new Date(data.readAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", hour: "numeric", minute: "2-digit" });
  return { source: "System Creation FMS (System Details)", period: data.period, filters: filters.join(" | ") || "none", note: `Read from the sheet on ${time}`, readAt: data.readAt };
}

/* ---------- functions Gemini can call ---------- */
const show = (s) => ({
  system: s.name, department: s.department, status: s.status, format: s.format, pc: s.pc, hod: s.hod, ...(s.role ? { personRole: s.role } : {}),
  ...(s.score == null ? { score: /no need/i.test(s.scoring) ? "not scored" : "no score: nothing planned, or no figures in the sheet" } : { score: s.score, planned: s.planned, done: s.done, pending: s.pending, onTime: s.onTime, late: s.late }),
});
const str = (description, extra = {}) => ({ type: "string", description, ...extra });
const def = (name, description, properties, required = []) => ({ type: "function", name, description, parameters: { type: "object", properties, required } });

export const systemDefinitions = [
  def("getSystems", "List, count or rank company systems (FMS, checklists, PMS, IMS): which are running, on hold or closed, and their scores, pending and late work. Not for a person's own score.", {
    status: str("Roll out = running. Leave out for running systems only; 'all' for every status.", { enum: [...STATUSES, "all"] }),
    department: str("Department name in English letters"), person: str("Someone who is PC, HOD, owner or doer of a system, in English letters"),
    format: str("Kind of system", { enum: ["FMS", "Checklist", "PMS", "IMS"] }), sort: str("Ranking", { enum: Object.keys(SORTS) }),
    limit: { type: "integer", description: `How many rows, 1 to ${config.maxRows}` },
  }),
  def("getSystemDetail", "Status, score, people and activity counts of one FMS, checklist or system.", { name: str("System name, in English letters") }, ["name"]),
  def("getFmsProcess", "The steps of one FMS: what is done, who does each step, the time allowed and the purpose. Not for scores or pending counts.", { name: str("FMS name, in English letters", { enum: PROCESSES.map((p) => p.name) }) }, ["name"]),
  def("getGuide", "How things work: score formula, how data reaches the master sheet, FMS structure, system stages, employee sheets.", {
    topic: str(Object.entries(GUIDE).map(([k, v]) => `${k}: ${v.about}`).join("; "), { enum: Object.keys(GUIDE) }),
  }, ["topic"]),
];
export const isSystemFunction = (name) => systemDefinitions.some((d) => d.name === name);

export async function runSystemFunction(getSystems, name, args) {
  const a = args && typeof args === "object" ? args : {};
  if (name === "getGuide") return Object.hasOwn(GUIDE, a.topic) ? { topic: a.topic, guide: GUIDE[a.topic].en } : { error: `Use one of: ${Object.keys(GUIDE).join(", ")}.` };
  if (name === "getFmsProcess") return processForAi(a.name);
  let data;
  try { data = await getSystems(); } catch { return { error: "The System Details sheet could not be read right now." }; }
  if (name === "getSystemDetail") {
    const r = findSystem(a.name, data.systems);
    if (r.hit) return { ...show(r.hit), owner: r.hit.owner, file: r.hit.file, dataEntryBy: r.hit.source, doers: r.hit.doers.slice(0, 600), meta: metaOf(data) };
    return r.choices ? { needChoice: "system", asked: a.name, choices: r.choices.map((s) => `${s.name} (${s.status})`) } : { notFound: "system", asked: a.name, suggestions: [] };
  }
  if (a.status && a.status !== "all" && !STATUSES.includes(a.status)) return { error: `Use one of: ${STATUSES.join(", ")}, all.` };
  if (a.sort && !Object.hasOwn(SORTS, a.sort)) return { error: `Use one of: ${Object.keys(SORTS).join(", ")}.` };
  const r = querySystems(data, { ...a, status: a.status || RUNNING });
  if (r.notFound) return r;
  const limit = Math.min(config.maxRows, Math.max(1, Math.trunc(Number(a.limit)) || config.maxRows));
  return { countsByStatus: r.counts, matching: r.matching, shown: Math.min(limit, r.list.length), rows: r.list.slice(0, limit).map(show), meta: r.meta };
}
