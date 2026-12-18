   import express from "express";
   import { getDb, syncWater } from "./syncWater.js";
   import { verifyToken } from "./waterAuth.js";

   export const waterApi = express.Router();

   waterApi.use((req, res, next) => {
     const t = Date.now();
     console.log("->", req.method, req.originalUrl);
     res.on("finish", () => console.log("<-", res.statusCode, req.originalUrl, Date.now() - t + "ms"));
     next();
   });

// test route: no auth, no database
waterApi.get("/ping", (_, res) => res.json({ ok: true }));

// auth: set DISABLE_AUTH=true in .env only for local testing
   if (process.env.DISABLE_AUTH !== "true") {
     waterApi.use((req, res, next) => {
       const header = String(req.headers.authorization || "");
       const token = header.toLowerCase().startsWith("bearer ")
         ? header.slice(7).trim()
         : "";
       const user = verifyToken(token);
       if (!user) return res.status(401).json({ ok: false, error: "Unauthorized" });
       req.user = user;
       next();
     });
   }

const hours = (s) => { const m = String(s || "").match(/^(\d+):(\d+)(?::(\d+))?/); return m ? +m[1] + m[2] / 60 + (m[3] || 0) / 3600 : null; };
const num = (v) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isNaN(n) ? null : n; };
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const has = (v) => String(v ?? "").trim() !== "";
const round = (n) => Math.round(n * 100) / 100;

async function getCols(db) {
  const m = await db.collection("water_consumption_meta").findOne({ _id: "columns" });
  const columns = m?.columns || [];
  const groups = [{ name: "Basic Details", stage: 0, columns: [] }];
  for (const c of columns) {
    const x = c.name.match(/^Step (\d+) - (.*)$/);
    if (x) {
      let g = groups.find((g) => g.stage === +x[1]);
      if (!g) { g = { name: `Stage ${x[1]}`, stage: +x[1], columns: [] }; groups.push(g); }
      g.columns.push({ ...c, label: x[2] });
    } else groups[0].columns.push({ ...c, label: c.name });
  }
  return { columns, groups };
}

// find a column key inside a stage group by label pattern
const pick = (g, re) => g.columns.find((c) => re.test(c.label))?.key;

function stageStats(rows, g) {
  const kP = pick(g, /planned/i), kA = pick(g, /actual/i), kS = pick(g, /status/i), kD = pick(g, /delay/i), kR = pick(g, /remark/i);
  const planned = rows.filter((r) => has(r.data[kP]));
  const done = planned.filter((r) => has(r.data[kA]));
  const pending = planned.filter((r) => !has(r.data[kA]));
  const delays = planned.map((r) => hours(r.data[kD])).filter((h) => h !== null);
  const late = delays.filter((h) => h > 0).length;
  const statuses = {}, remarks = {};
  planned.forEach((r) => {
    const s = (r.data[kS] || "").trim() || "Blank"; statuses[s] = (statuses[s] || 0) + 1;
    const t = (r.data[kR] || "").trim(); if (t) remarks[t] = (remarks[t] || 0) + 1;
  });
  const byMachine = {};
  planned.forEach((r) => {
    const m = r.data["Machine No"] || "-";
    const b = (byMachine[m] ||= { machine: m, records: 0, completed: 0, pending: 0, delays: [], late: 0 });
    b.records++; has(r.data[kA]) ? b.completed++ : b.pending++;
    const h = hours(r.data[kD]); if (h !== null) { b.delays.push(h); if (h > 0) b.late++; }
  });
  return {
    stage: g.stage, name: g.name,
    totals: { planned: planned.length, completed: done.length, pending: pending.length, avgDelay: round(avg(delays)), onTime: pct(delays.length - late, delays.length), late: pct(late, delays.length) },
    statuses: Object.entries(statuses).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    remarks: Object.entries(remarks).map(([text, count]) => ({ text, count })).sort((a, b) => b.count - a.count).slice(0, 10),
    machines: Object.values(byMachine).map((b) => ({ machine: b.machine, records: b.records, completed: b.completed, pending: b.pending, avgDelay: round(avg(b.delays)), onTime: pct(b.delays.length - b.late, b.delays.length), late: pct(b.late, b.delays.length) })).sort((a, b) => b.records - a.records),
    pendingRows: pending.slice(0, 50).map((r) => ({ _id: r._id, date: r.data["Date"], machine: r.data["Machine No"], planned: r.data[kP] })),
  };
}

async function loadRows(q = {}) {
  const db = await getDb();
  const f = {};
  if (q.from || q.to) f.dateNum = { ...(q.from && { $gte: +q.from }), ...(q.to && { $lte: +q.to }) };
  if (q.machine) f["data.Machine No"] = q.machine;
  if (q.status) f["data.Final Status"] = q.status;
  if (q.search) f.rowText = { $regex: String(q.search).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") };
  return { db, rows: await db.collection("water_consumption_fms").find(f).sort({ dateNum: -1 }).toArray() };
}

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(500).json({ error: e.message }));

waterApi.get("/columns", wrap(async (_, res) => res.json(await getCols(await getDb()))));

waterApi.get("/machines", wrap(async (_, res) => {
  const db = await getDb();
  res.json(((await db.collection("water_consumption_fms").distinct("data.Machine No")) || []).filter(Boolean).sort());
}));

waterApi.get("/rows", wrap(async (req, res) => {
  const { rows } = await loadRows(req.query);
  const page = Math.max(1, +req.query.page || 1), limit = Math.min(200, +req.query.limit || 50);
  res.json({ total: rows.length, page, limit, rows: rows.slice((page - 1) * limit, page * limit) });
}));

waterApi.get("/summary", wrap(async (req, res) => {
  const { db, rows } = await loadRows(req.query);
  const { groups } = await getCols(db);
  const stages = groups.filter((g) => g.stage > 0).map((g) => stageStats(rows, g));
  const solved = rows.filter((r) => /solved/i.test(r.data["Final Status"] || "")).length;
  const escalated = rows.filter((r) => Object.entries(r.data).some(([k, v]) => /^Step \d+ - Status$/i.test(k) && /escalat/i.test(v))).length;
  const cons = rows.map((r) => num(r.data["Avg Cons (Last 7 Days)"])).filter((n) => n !== null);
  const delayAll = stages.length ? stages[0].totals.avgDelay : 0;
  const mm = {};
  rows.forEach((r) => {
    const m = r.data["Machine No"]; if (!m) return;
    const b = (mm[m] ||= { machine: m, records: 0, solved: 0, cons: [], delays: [], late: 0 });
    b.records++; if (/solved/i.test(r.data["Final Status"] || "")) b.solved++;
    const c = num(r.data["Avg Cons (Last 7 Days)"]); if (c !== null) b.cons.push(c);
    groups.filter((g) => g.stage === 1).forEach((g) => { const h = hours(r.data[pick(g, /delay/i)]); if (h !== null) { b.delays.push(h); if (h > 0) b.late++; } });
  });
  const ranking = Object.values(mm).map((b) => ({ machine: b.machine, records: b.records, avgCons: round(avg(b.cons)), pending: b.records - b.solved, completion: pct(b.solved, b.records), onTime: pct(b.delays.length - b.late, b.delays.length), late: pct(b.late, b.delays.length) })).sort((a, b) => b.completion - a.completion || b.records - a.records);
  const insights = [];
  if (stages.length) { const w = [...stages].sort((a, b) => b.totals.pending - a.totals.pending)[0]; insights.push({ tone: "warn", text: `${w.name} has the highest pending count (${w.totals.pending}).` }); }
  const slow = [...ranking].sort((a, b) => b.late - a.late)[0]; if (slow) insights.push({ tone: "warn", text: `${slow.machine} has the highest late share (${slow.late}%).` });
  const best = ranking[0]; if (best) insights.push({ tone: "good", text: `${best.machine} leads with ${best.completion}% completion across ${best.records} records.` });
  insights.push({ tone: "good", text: `Overall completion rate is ${pct(solved, rows.length)}% across ${rows.length} records.` });
  res.json({ kpis: { total: rows.length, machines: Object.keys(mm).length, solved, escalated, pending: rows.length - solved, avgCons: round(avg(cons)), avgDelay: delayAll, completion: pct(solved, rows.length) }, insights, ranking, stages: stages.map((s) => ({ stage: s.stage, name: s.name, ...s.totals })) });
}));

waterApi.get("/reports/stage/:n", wrap(async (req, res) => {
  const { db, rows } = await loadRows(req.query);
  const g = (await getCols(db)).groups.find((g) => g.stage === +req.params.n);
  if (!g) return res.status(404).json({ error: "Stage not found" });
  res.json(stageStats(rows, g));
}));

waterApi.post("/sync", wrap(async (_, res) => res.json(await syncWater("api"))));