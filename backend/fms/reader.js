// Opens one system's spreadsheet (read-only) and returns its jobs in a small form.
import { FEEDER, columnsOf, findWork, keepCounted, rangesOf, readFeeder, readWork } from "./parse.js";
import { letter } from "../work/layout.js";

const quote = (t) => `'${t.replace(/'/g, "''")}'`, TOP = 12, DAY = 86400_000;

// ask(work): runs one Google call; the caller keeps the calls apart. `plan` = what readPlan returned before, or null.
export async function readPlan(ask, id, now = Date.now()) {
  const meta = await ask((s) => s.get({ spreadsheetId: id, fields: "sheets.properties(title,sheetId,hidden,gridProperties(rowCount,columnCount))" }));
  const all = meta.sheets.map((s) => s.properties).filter((p) => p.gridProperties), feeder = all.find((p) => FEEDER.test(p.title.trim()))?.title || null;
  const tabs = all.filter((p) => !p.hidden && !FEEDER.test(p.title.trim()) && findWork(p.title, [["x", "Planned", "Actual"]]));
  const tops = tabs.length ? (await ask((s) => s.values.batchGet({ spreadsheetId: id, ranges: tabs.map((p) => `${quote(p.title)}!A1:${letter(Math.min(p.gridProperties.columnCount, 160) - 1)}${Math.min(TOP, p.gridProperties.rowCount)}`) }))).valueRanges : [];
  const work = tabs.flatMap((p, i) => { const w = findWork(p.title, tops[i].values || []); return w ? [{ ...w, gid: p.sheetId }] : []; });
  return { feeder, work, at: now };
}
export const planIsOld = (plan, now = Date.now()) => !plan || now - plan.at > DAY;

export async function readSystem(ask, id, plan) {
  if (!plan.feeder) return { jobs: [], own: null, work: { stages: [], doers: [], jobs: [] }, problem: "This sheet has no Data Feeder tab, so it gives no numbers." };
  const ranges = [`${quote(plan.feeder)}!A1:K5`, `${quote(plan.feeder)}!J8:K`, ...plan.work.flatMap(rangesOf)];
  const got = (await ask((s) => s.values.batchGet({ spreadsheetId: id, ranges, valueRenderOption: "UNFORMATTED_VALUE" }))).valueRanges.map((v) => v.values || []);
  const feeder = readFeeder(got[0], got[1]), out = { stages: [], doers: [], jobs: [] }, doers = new Map();
  let at = 2;
  for (const w of plan.work) {
    const columns = new Map(columnsOf(w).map((c) => [c, got[at++].map((r) => r[0] ?? "")]));
    readWork(w, columns, out, doers);
    for (const s of out.stages) if (s.tab === w.title) s.gid = w.gid;
  }
  return { ...feeder, work: keepCounted(out, feeder.jobs), problem: feeder.jobs.length ? "" : "The Data Feeder tab has no jobs with a Plan date." };
}
