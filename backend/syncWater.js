// syncWater.js  — Google Sheet "Water Consumption" -> MongoDB water_consumption_fms
import "dotenv/config";
import path from "path";
import crypto from "crypto";
import { fileURLToPath, pathToFileURL } from "url";
import { google } from "googleapis";
import { MongoClient } from "mongodb";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SHEET_ID = "1sRxum5JfOmBQeAKwGaHpK_1KF8tpfckaPzFXixlnY7E";
const TAB = "Water Consumption";
const HEADER_ROW = 7;
const DATA_START_ROW = 8;
const DB_NAME = "autoscore";
const COLLECTION = "water_consumption_fms";
const META = "water_consumption_meta";
const LOGS = "water_consumption_sync_logs";

let running = false; // stops overlapping syncs
let clientPromise = null;

function getDb() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) return Promise.reject(new Error("MONGO_URI missing in .env"));
  if (!clientPromise) {
    clientPromise = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 })
      .connect()
      .catch((e) => { clientPromise = null; throw e; });
  }
  return clientPromise.then((c) => c.db(DB_NAME));
}

function colLetter(i) {
  let s = ""; i += 1;
  while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
  return s;
}

// Blank header -> "Column AH". Follow-up groups -> "Step N - ...". Duplicates get "(2)".
function buildColumns(rawHeaders, width) {
  const used = new Set();
  const cols = [];
  let step = 0;
  for (let i = 0; i < width; i++) {
    const base = String(rawHeaders[i] ?? "").replace(/\s+/g, " ").trim();
    if (/^planned (time|date)$/i.test(base)) step++;
    if (/^bs status$/i.test(base)) step = 0;
    let name = base || `Column ${colLetter(i)}`;
    if (base && step > 0) name = `Step ${step} - ${base.charAt(0).toUpperCase()}${base.slice(1)}`;
    let cand = name, n = 2;
    while (used.has(cand.toLowerCase())) cand = `${name} (${n++})`;
    used.add(cand.toLowerCase());
    cols.push({ index: i, letter: colLetter(i), name: cand, key: cand.replace(/[.$]/g, "_") });
  }
  return cols;
}

// "28/05/2024" -> 20240528 (for date filter + sorting)
function dateNumOf(s) {
  const m = String(s || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : null;
}

async function fetchValues() {
  const auth = new google.auth.GoogleAuth({
    keyFile: path.join(__dirname, "credentials.json"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  const sheets = google.sheets({ version: "v4", auth });
  let delay = 1000;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: `'${TAB}'!A${HEADER_ROW}:ZZ`,
        valueRenderOption: "FORMATTED_VALUE", // dates/times exactly as shown in the sheet
      });
      return res.data.values || [];
    } catch (err) {
      const status = Number(err.code || (err.response && err.response.status));
      const retry = [429, 500, 502, 503, 504].includes(status);
      if (!retry || attempt === 5) throw err;
      await new Promise((r) => setTimeout(r, delay));
      delay *= 2;
    }
  }
}

async function syncWater(triggeredBy = "script") {
  if (running) return { status: "skipped", reason: "A sync is already running" };
  running = true;
  const startedAt = new Date();
  const s = {
    status: "running", triggeredBy, startedAt, sourceRows: 0, inserted: 0, updated: 0,
    unchanged: 0, blankSkipped: 0, missingFromSource: 0, errors: [],
  };
  let db = null;
  try {
    db = await getDb();
    const col = db.collection(COLLECTION);
    await col.createIndex({ sourceKey: 1 }, { unique: true });
    await col.createIndex({ dateNum: 1 });

    const values = await fetchValues();
    if (!values.length) throw new Error("No data returned. Check tab name and header row.");

    const headerRow = values[0];
    const dataRows = values.slice(DATA_START_ROW - HEADER_ROW);
    let width = headerRow.length;
    for (const r of dataRows) if (r.length > width) width = r.length;

    const all = buildColumns(headerRow, width);
    const iDate = all.findIndex((c) => c.name === "Date");
    const iMach = all.findIndex((c) => c.name === "Machine No");
    const filled = (r, i) => i > -1 && String(r[i] ?? "").trim() !== "";

    // A real record needs a Date or Machine No (calculation columns can be filled on empty rows)
    const real = [];
    dataRows.forEach((r, i) => {
      const ok = iDate > -1 || iMach > -1
        ? filled(r, iDate) || filled(r, iMach)
        : r.some((v) => String(v).trim() !== "");
      if (ok) real.push({ rowNumber: DATA_START_ROW + i, raw: r });
      else s.blankSkipped++;
    });

    // Keep only columns with a header or at least one value
    const keep = all.filter(
      (c) =>
        String(headerRow[c.index] ?? "").trim() !== "" ||
        real.some((x) => String(x.raw[c.index] ?? "").trim() !== "")
    );
    const keys = keep.map((c) => c.key);
    const dateKept = keep.findIndex((c) => c.name === "Date");

    // Existing hashes so only new/changed rows are written
    const existing = new Map();
    const cur = col.find(
      { "source.spreadsheetId": SHEET_ID, "source.sheetTab": TAB },
      { projection: { sourceKey: 1, contentHash: 1 } }
    );
    for await (const d of cur) existing.set(d.sourceKey, d.contentHash);

    const now = new Date();
    const seen = new Set();
    const ops = [];
    for (const x of real) {
      const cells = keep.map((c) => String(x.raw[c.index] ?? ""));
      const sourceKey = `${SHEET_ID}:${TAB}:row:${x.rowNumber}`;
      seen.add(sourceKey);
      s.sourceRows++;
      const contentHash = crypto.createHash("sha1").update(JSON.stringify([keys, cells])).digest("hex");
      const prev = existing.get(sourceKey);
      if (prev === contentHash) { s.unchanged++; continue; }
      if (prev === undefined) s.inserted++; else s.updated++;

      const data = {};
      keep.forEach((c, i) => { data[c.key] = cells[i]; });
      ops.push({
        updateOne: {
          filter: { sourceKey },
          update: {
            $set: {
              source: { spreadsheetId: SHEET_ID, sheetTab: TAB, rowNumber: x.rowNumber },
              data,                                   // keyed by column name
              rowValues: cells,                       // original column order
              rowText: cells.join(" ").toLowerCase(), // for search
              dateNum: dateKept > -1 ? dateNumOf(cells[dateKept]) : null,
              contentHash, lastSyncedAt: now, updatedAt: now,
            },
            $setOnInsert: { createdAt: now },
          },
          upsert: true,
        },
      });
    }

    // Rows in DB but not in this read: only counted, NEVER deleted
    s.missingFromSource = [...existing.keys()].filter((k) => !seen.has(k)).length;

    for (let i = 0; i < ops.length; i += 500) {
      await col.bulkWrite(ops.slice(i, i + 500), { ordered: false });
    }

    await db.collection(META).updateOne(
      { _id: "columns" },
      { $set: { columns: keep.map(({ name, key, letter }) => ({ name, key, letter })), lastSyncedAt: now } },
      { upsert: true }
    );
    s.status = "success";
  } catch (err) {
    s.status = "failed";
    s.errors.push(err.message);
    console.error("[water-sync] FAILED:", err.message);
  } finally {
    s.finishedAt = new Date();
    s.durationMs = s.finishedAt - startedAt;
    try { if (db) await db.collection(LOGS).insertOne({ ...s }); } catch (e) { /* ignore log errors */ }
    console.log(
      `[water-sync] ${s.status} | source=${s.sourceRows} new=${s.inserted} updated=${s.updated} ` +
      `unchanged=${s.unchanged} blank=${s.blankSkipped} missing=${s.missingFromSource} (${s.durationMs}ms)`
    );
    running = false;
  }
  return s;
}

export { syncWater, getDb };

// Run directly:  node syncWater.js
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  syncWater("manual-script").then((s) => process.exit(s.status === "success" ? 0 : 1));
}