// ERP -> MongoDB ("erpDaily"): one document for each day, with totals only. Runs on a PC in the office, because the
// ERP server cannot be reached from the internet:  node erp/sync.js [--all]
// Needs ERP_SERVER, ERP_USER, ERP_PASSWORD and MONGO_URI in backend/.env.
import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), DAY = 86400000;
const RECENT = 60; // days that are read again each time, because entries are made and corrected later. Once a day: the whole year.
export const isoDay = (ms) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10); // the date in India
const addDays = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const yearOf = (day) => Number(day.slice(0, 4)) - (day.slice(5) < "04-01" ? 1 : 0); // the year starts on 1 April
const num = (v) => Math.round((Number(v) || 0) * 100) / 100;

// The ERP has one database for each year: Decent_2627 is April 2026 to March 2027.
export function parts(from, to, prefix = "Decent_") {
  const out = [];
  for (let y = yearOf(from); y <= yearOf(to); y++) out.push({ database: `${prefix}${String(y % 100).padStart(2, "0")}${String((y + 1) % 100).padStart(2, "0")}`, from: from > `${y}-04-01` ? from : `${y}-04-01`, to: to < `${y + 1}-03-31` ? to : `${y + 1}-03-31` });
  return out;
}

export function toDays({ production, inward }) {
  const days = new Map(), of = (d) => days.get(d) || days.set(d, { _id: d, production: [], inward: [] }).get(d);
  for (const [d, process, seq, master, fresh, repeat, taka, entries] of production) of(d).production.push({ process: process || "No process", seq: seq ?? 9999, master: master || "No master", fresh: num(fresh), repeat: num(repeat), taka: num(taka), entries });
  for (const [d, master, type, meter, taka, lots] of inward) of(d).inward.push({ master: master || "No master", type: type || "", meter: num(meter), taka: num(taka), lots });
  return [...days.values()].sort((a, b) => (a._id < b._id ? -1 : 1));
}

function readErp({ database, from, to }) {
  return new Promise((yes, no) => execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(HERE, "read.ps1"), "-Database", database, "-From", from, "-To", to],
    { maxBuffer: 200e6, timeout: 300_000, windowsHide: true }, (e, out, err) => { if (e) return no(new Error(`${database}: ${String(err).trim() || e.message}`)); try { yes(JSON.parse(out)); } catch { no(new Error(`${database}: the answer could not be read`)); } }));
}

export async function syncErp(db, { all = false, read = readErp, now = Date.now, log = console.log } = {}) {
  const col = db.collection("erpDaily"), meta = db.collection("erpMeta"), today = isoDay(now()), old = await meta.findOne({ _id: "sync" });
  const whole = all || !old?.wholeAt || now() - Date.parse(old.wholeAt) > DAY, from = whole ? `${yearOf(today)}-04-01` : addDays(today, -RECENT);
  let count = 0;
  for (const p of parts(from < addDays(today, -RECENT) ? from : addDays(today, -RECENT), today)) {
    let data;
    try { data = await read(p); } catch (e) {
      if (p.database !== parts(today, today)[0].database) { log(`Skipped ${e.message}`); continue; } // last year's: what was saved stays
      throw e;
    }
    const days = toDays(data);
    if (!days.length) { log(`${p.database}: nothing from ${p.from} to ${p.to}`); continue; } // never empties the page because of an odd answer
    await col.bulkWrite(days.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })), { ordered: false });
    await col.deleteMany({ _id: { $gte: p.from, $lte: p.to, $nin: days.map((d) => d._id) } }); // days whose entries were all taken out
    count += days.length;
  }
  if (!count) throw new Error("The ERP gave no days at all.");
  const at = new Date(now()).toISOString();
  await meta.updateOne({ _id: "sync" }, { $set: { at, days: count, ...(whole && { wholeAt: at }) } }, { upsert: true });
  log(`${count} days saved, from ${from}`);
  return count;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { default: dotenv } = await import("dotenv"), { MongoClient } = await import("mongodb");
  dotenv.config({ path: path.join(HERE, "..", ".env"), quiet: true });
  const missing = ["ERP_SERVER", "ERP_USER", "ERP_PASSWORD", "MONGO_URI"].filter((k) => !process.env[k]);
  if (missing.length) { console.error(`Missing in backend/.env: ${missing.join(", ")}`); process.exit(1); }
  const client = new MongoClient(process.env.MONGO_URI);
  console.log(new Date().toLocaleString("en-GB"));
  try { await client.connect(); await syncErp(client.db("autoscore"), { all: process.argv.includes("--all") }); }
  catch (e) { console.error("ERP sync failed:", e.message); process.exitCode = 1; } finally { await client.close(); }
}
