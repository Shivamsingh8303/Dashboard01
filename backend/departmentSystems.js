// Department Score -> rolled-out systems per department.
// Source (READ-ONLY): spreadsheet below, tab "System Details", headers row 6, data from row 7.
// POST /getDepartmentSystems -> { ok, groups: { "<DASHBOARD DEPT>": [system, ...] }, total, fetchedAt, stale? }
import { google } from "googleapis";
import { googleAuth } from "./sheetSync.js";
import { PERMISSIONS, isAdmin } from "./access/rules.js";

const SPREADSHEET_ID = "1vb3cFYqx3GYUDhJK7AZZF8Ty5HFlgcHH0XLZuFKmDuY";
const RANGE = "'System Details'!A7:BC";
const CACHE_MS = 5 * 60 * 1000;

// Dashboard department -> sheet department(s). Upper/lower case and extra spaces are ignored.
// Any dashboard department not listed here matches a sheet department with exactly the same name.
export const DEPT_MAP = {
  "QC": ["QC"],
  "MARKET & SALES": ["Marketing + Sales"],
  "PRODUCTION": ["Production"],
  "ACCOUNT": ["Account"],
  "MAINTENANCE": ["Maintainance", "Maintenance + Costing"],
  "ADMIN": ["Admin", "Admin + Costing"],
  "MDO": ["MDO"],
  "MIS": ["MIS"],
  "HR": ["HR"],
  "COSTING": ["Costing", "Maintenance + Costing", "Admin + Costing"],
};

// Column letters -> output fields (sheet values are returned as they are, never recalculated).
const COLS = {
  status: "B", ranking: "C", name: "D", department: "E", file: "F", dashboard: "H",
  format: "I", dataSource: "J", pc: "L", hod: "N", owner: "O",
  pctNotDone: "AW", pctNotOnTime: "AX", totalActivities: "AY", activitiesDone: "AZ",
  activitiesNotDone: "BA", doneOnTime: "BB", doneNotOnTime: "BC",
};

export const normDept = (s) => String(s || "").trim().replace(/\s+/g, " ").toUpperCase();
const colIdx = (letters) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const isHttp = (u) => /^https?:\/\//i.test(String(u || "").trim());

// First http(s) link attached to a cell: hyperlink -> rich-text link -> smart chip -> URL in the text.
function cellLink(cell) {
  if (!cell) return "";
  const candidates = [
    cell.hyperlink,
    ...(cell.textFormatRuns || []).map((r) => r.format?.link?.uri),
    ...(cell.chipRuns || []).map((r) => r.chip?.richLinkProperties?.uri),
    (String(cell.formattedValue || "").match(/https?:\/\/[^\s"'<>]+/i) || [])[0],
  ];
  const url = candidates.find(isHttp);
  return url ? String(url).trim() : "";
}

const text = (cell) => String(cell?.formattedValue ?? "").trim();

// sheet department (normalized) -> dashboard departments that include it
function dashboardDeptsFor(sheetDept) {
  const key = normDept(sheetDept);
  const hits = Object.entries(DEPT_MAP)
    .filter(([, list]) => list.some((s) => normDept(s) === key))
    .map(([dash]) => normDept(dash));
  return hits.length ? hits : [key]; // no mapping -> exact name match
}

async function fetchSystems() {
  const sheets = google.sheets({ version: "v4", auth: googleAuth() });
  const res = await sheets.spreadsheets.get({
    spreadsheetId: SPREADSHEET_ID,
    ranges: [RANGE],
    includeGridData: true,
    fields: "sheets.data.rowData.values(formattedValue,hyperlink,textFormatRuns.format.link.uri,chipRuns.chip.richLinkProperties.uri)",
  });
  const rows = res.data.sheets?.[0]?.data?.[0]?.rowData || [];
  const at = (cells, key) => cells[colIdx(COLS[key])];

  const groups = {};
  let total = 0;
  for (const row of rows) {
    const cells = row.values || [];
    if (text(at(cells, "status")) !== "Roll out" || !text(at(cells, "name"))) continue;
    total++;
    const sys = {
      name: text(at(cells, "name")),
      ranking: text(at(cells, "ranking")),
      department: text(at(cells, "department")),
      fileUrl: cellLink(at(cells, "file")),
      dashboardUrl: cellLink(at(cells, "dashboard")),
      format: text(at(cells, "format")),
      dataSource: text(at(cells, "dataSource")),
      pc: text(at(cells, "pc")),
      pctNotDone: text(at(cells, "pctNotDone")),
      pctNotOnTime: text(at(cells, "pctNotOnTime")),
      totalActivities: text(at(cells, "totalActivities")),
      activitiesDone: text(at(cells, "activitiesDone")),
      activitiesNotDone: text(at(cells, "activitiesNotDone")),
      doneOnTime: text(at(cells, "doneOnTime")),
      doneNotOnTime: text(at(cells, "doneNotOnTime")),
      hod: text(at(cells, "hod")),
      owner: text(at(cells, "owner")),
    };
    for (const d of dashboardDeptsFor(sys.department)) (groups[d] ||= []).push(sys);
  }
  return { groups, total, fetchedAt: new Date().toISOString() };
}

let cache = null;       // last good result
let inflight = null;    // shared promise while Google is being read

async function current() {
  if (cache && Date.now() - Date.parse(cache.fetchedAt) < CACHE_MS) return cache;
  inflight ||= fetchSystems().finally(() => { inflight = null; });
  return (cache = await inflight);
}
// Every rolled-out system once, for the FMS pages.
export async function rolledOut() {
  const { groups } = await current().catch((e) => { if (cache) return cache; throw e; });
  return [...new Set(Object.values(groups).flat())].map((s) => ({ ...s, depts: dashboardDeptsFor(s.department), id: /\/spreadsheets\/d\/([\w-]{20,})/.exec(s.fileUrl)?.[1] || null }));
}

// catalog: the systems in use (access/store.js). numbers(user): which of them this person may see. Links only for systems that are ON for them.
export default function registerDepartmentSystemRoutes(app, { guard, catalog, numbers }) {
  app.post("/getDepartmentSystems", guard, async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const [list, see] = await Promise.all([catalog(), numbers(req.user)]), groups = {}, all = isAdmin(req.user);
      let total = 0;
      for (const { depts, ...s } of list) {
        const permissions = all ? PERMISSIONS : see.may.get(s.key) || [];
        if (!permissions.length && (!see.all || see.not.has(s.key))) continue;
        total++;
        const one = permissions.length ? { ...s, permissions } : { ...s, fileUrl: "", dashboardUrl: "", permissions };
        for (const d of depts.length ? depts : ["OTHER"]) (groups[normDept(d)] ||= []).push(one);
      }
      res.json({ ok: true, groups, total, fetchedAt: cache?.fetchedAt || new Date().toISOString() });
    } catch (e) {
      console.error("getDepartmentSystems:", e.message);
      const denied = /permission|403|not have access/i.test(e.message);
      res.json({ ok: false, error: denied ? "The server cannot open the System Details sheet (no permission)." : "The list of systems could not be loaded. Try again." });
    }
  });
}
