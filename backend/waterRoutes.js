// waterRoutes.js — POST /getWaterData, POST /syncWater (admin), 5-minute scheduler
import express from "express";
import { getDb, syncWater } from "./syncWater.js";
import { verifyToken } from "./waterAuth.js";

const router = express.Router();
const COLLECTION = "water_consumption_fms";

const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isoToNum = (s) => {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : 0;
};

function auth(req, res) {
  const u = verifyToken(req.body && req.body.token);
  if (!u) { res.status(401).json({ ok: false, error: "Unauthorized" }); return null; }
  return u;
}

router.post("/getWaterData", async (req, res) => {
  const user = auth(req, res);
  if (!user) return;
  try {
    const p = req.body || {};
    const db = await getDb();
    const col = db.collection(COLLECTION);
    const meta = await db.collection("water_consumption_meta").findOne({ _id: "columns" });
    const columns = (meta && meta.columns) || [];
    const headers = columns.map((c) => c.name);
    const keyOf = {};
    columns.forEach((c) => { keyOf[c.name] = c.key; });

    const and = [];
    const q = String(p.q || "").trim().toLowerCase();
    if (q) and.push({ rowText: { $regex: escapeRegex(q) } });
    if (p.filterCol && p.filterVal && keyOf[p.filterCol]) {
      and.push({ ["data." + keyOf[p.filterCol]]: String(p.filterVal) });
    }
    const from = isoToNum(p.dateFrom), to = isoToNum(p.dateTo);
    if (from || to) {
      const r = {};
      if (from) r.$gte = from;
      if (to) r.$lte = to;
      and.push({ dateNum: r });
    }
    const filter = and.length ? { $and: and } : {};

    const pageSize = clamp(Number(p.pageSize) || 50, 1, 200);
    const total = await col.countDocuments(filter);
    const pages = Math.max(Math.ceil(total / pageSize), 1);
    const page = clamp(Number(p.page) || 1, 1, pages);

    const dir = String(p.sortDir).toLowerCase() === "desc" ? -1 : 1;
    let sort = { "source.rowNumber": 1 };
    if (p.sortCol === "Date") sort = { dateNum: dir, "source.rowNumber": 1 };
    else if (keyOf[p.sortCol]) sort = { ["data." + keyOf[p.sortCol]]: dir, "source.rowNumber": 1 };

    const docs = await col
      .find(filter)
      .sort(sort)
      .collation({ locale: "en", numericOrdering: true })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .project({ rowValues: 1, "source.rowNumber": 1 })
      .toArray();

    const options = {};
    for (const h of ["Final Status", "BS status"]) {
      if (keyOf[h]) {
        const vals = await col.distinct("data." + keyOf[h]);
        options[h] = vals.filter((v) => String(v).trim() !== "").sort();
      }
    }

    res.json({
      ok: true, headers,
      rows: docs.map((d) => ({ row: d.source.rowNumber, cells: d.rowValues })),
      total, page, pageSize, pages, options,
      syncedAt: meta ? meta.lastSyncedAt : null,
    });
  } catch (err) {
    console.error("[getWaterData]", err.message);
    res.status(500).json({ ok: false, error: "Could not load water data" });
  }
});

// Manual sync: admins only
router.post("/syncWater", async (req, res) => {
  const user = auth(req, res);
  if (!user) return;
  if (String(user.role).toLowerCase() !== "admin") {
    return res.status(403).json({ ok: false, error: "Admin only" });
  }
  const summary = await syncWater("manual:" + user.username);
  res.json({ ok: summary.status !== "failed", summary });
});

// Auto sync every 5 minutes (+ once at startup)
function startWaterScheduler() {
  const run = () => syncWater("auto").catch((e) => console.error("[water-sync]", e.message));
  run();
  setInterval(run, 5 * 60 * 1000);
}

export { router as waterRouter, startWaterScheduler };