// Google Sheet (DATA!A:R) -> MongoDB autoscore.scoring
// Shared by the server ("Sync Now" button + auto sync) and sync.cjs (run.bat).
//
// Google credentials, first one found:
//   1. env GOOGLE_CREDENTIALS_JSON  (the whole service-account JSON as text)
//   2. /etc/secrets/credentials.json (Render "Secret File")
//   3. backend/credentials.json      (local PC)
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { google } from "googleapis";
import { keyOf, sheetStatus } from "./employeeStatus.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SHEET_ID = "1OUGIjQle3Gx1cQcRJZ4a6UpsxfRK0xUGJoT889LSpOM";
const RANGE = "DATA!A1:R";
const DB_NAME = "autoscore";
const COL = "scoring";

// The address a sheet has to be shared with.
export async function googleAccount() {
  try { return (await googleAuth().getCredentials()).client_email || ""; } catch { return ""; }
}

export function googleAuth(scopes = ["https://www.googleapis.com/auth/spreadsheets.readonly"]) {
  if (process.env.GOOGLE_CREDENTIALS_JSON) {
    return new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON), scopes });
  }
  for (const f of ["/etc/secrets/credentials.json", path.join(__dirname, "credentials.json")]) {
    if (fs.existsSync(f)) return new google.auth.GoogleAuth({ keyFile: f, scopes });
  }
  throw new Error("Google credentials not found (set GOOGLE_CREDENTIALS_JSON or add credentials.json).");
}

function colIndex(headers, match, fallback) {
  const i = headers.findIndex((h) => h && match(String(h).trim().toUpperCase()));
  return i === -1 ? fallback : i;
}

// 'EMPLOYEE LIST': A department, B Active / Inactive, C name with the doer's own sheet as a smart chip.
async function loadDoerList(sheets) {
  const res = await sheets.spreadsheets.get({
    spreadsheetId: SHEET_ID,
    ranges: ["'EMPLOYEE LIST'!A2:C"],
    fields: "sheets.data.rowData.values(formattedValue,hyperlink,chipRuns)",
  });
  const links = new Map(), people = new Map(); // by name in capital letters
  for (const row of res.data.sheets?.[0]?.data?.[0]?.rowData || []) {
    const cell = row.values?.[2], text = (i) => String(row.values?.[i]?.formattedValue || "").trim();
    const name = String(cell?.formattedValue || "").trim().toUpperCase();
    if (!name) continue;
    if (!people.has(name)) people.set(name, { name: text(2), dept: /^(not found|#)/i.test(text(0)) ? "" : text(0), link: "", days: 0, sheet: sheetStatus(text(1)) });
    const url = (cell.chipRuns || []).map((c) => c.chip?.richLinkProperties?.uri).find(Boolean) || cell.hyperlink;
    if (url && !links.has(name)) links.set(name, url);
  }
  return { links, people };
}

/**
 * Read the sheet and replace autoscore.scoring.
 * @param {import("mongodb").MongoClient} client  connected client
 * Nothing is written when the sheet has not changed since the last sync.
 * @param {{dryRun?: boolean, log?: (msg: string) => void, sheets?: object}} opts
 */
export async function syncSheetToMongo(client, { dryRun = false, log = console.log, sheets = google.sheets({ version: "v4", auth: googleAuth() }) } = {}) {
  const t0 = Date.now();

  const res = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: RANGE });
  const rows = res.data.values || [];
  if (!rows.length) throw new Error(`No data found in ${RANGE}`);
  const headers = rows[0].map((h) => String(h || "").trim());

  const nameIdx = colIndex(headers, (h) => h === "PERSON NAME", 1);       // B
  const statusIdx = colIndex(headers, (h) => h.includes("ACTIVE"), 15);   // P
  const linkIdx = colIndex(headers, (h) => h === "LINK", 17);             // R
  const linkHeader = headers[linkIdx] || "Link";
  const { links: doerLinks, people } = await loadDoerList(sheets);

  const docs = rows.slice(1)
    .filter((r) => String(r[nameIdx] || "").trim()) // Inactive people too: an Admin can make them Active in the application
    .map((r) => {
      const doc = {};
      headers.forEach((h, i) => { if (h) doc[h] = r[i] || null; });
      doc[linkHeader] = doerLinks.get(String(r[nameIdx]).trim().toUpperCase()) || null;
      return doc;
    });

  const counted = docs.filter((d) => ["ACTIVE", "#N/A"].includes(String(d[headers[statusIdx]] || "").trim().toUpperCase())); // what the dashboard shows
  for (const d of docs) {
    const name = String(d[headers[nameIdx]]).trim(), key = keyOf(name), p = people.get(key) || { name, link: "", days: 0 };
    people.set(key, Object.assign(p, { name, dept: String(d.Department || p.dept || "").trim(), link: d[linkHeader] || "", days: p.days + 1, sheet: sheetStatus(d[headers[statusIdx]]) }));
  }

  const stats = {
    sheetRows: rows.length - 1,
    rows: counted.length,
    stored: docs.length,
    columns: headers.filter(Boolean).length,
    doers: new Set(counted.map((d) => d[headers[nameIdx]])).size,
    doersWithLink: new Set(counted.filter((d) => d[linkHeader]).map((d) => d[headers[nameIdx]])).size,
  };
  log(`Sheet: ${stats.sheetRows} rows, ${stats.columns} columns -> ${stats.rows} rows to sync (${stats.doers} doers, ${stats.doersWithLink} with sheet link)`);
  if (!counted.length) throw new Error("0 rows to sync - aborting so the existing data is not wiped.");
  if (dryRun) return { ...stats, dryRun: true, ms: Date.now() - t0 };

  const db = client.db(DB_NAME), logs = db.collection("sync_logs"), source = "sheet->scoring";
  const list = [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
  await db.collection("employeeList").replaceOne({ _id: "list" }, { people: list, at: new Date().toISOString() }, { upsert: true }); // the Doers page
  const sum = crypto.createHash("sha256");
  for (const d of docs) sum.update(JSON.stringify(d));
  const hash = sum.digest("hex");
  const [prev, stored] = await Promise.all([logs.find({ source }).sort({ finishedAt: -1 }).limit(1).next(), db.collection(COL).countDocuments()]);
  const finish = async (more) => {
    const finishedAt = new Date().toISOString(), out = { ...stats, ms: Date.now() - t0, finishedAt, changedAt: finishedAt, hash, ...more };
    await logs.insertOne({ ...out, source }).catch(() => {});
    log(`Done in ${Math.round(out.ms / 1000)}s`);
    return out;
  };
  if (prev?.hash === hash && stored === docs.length) {
    log("The sheet has not changed since the last sync. Nothing to write.");
    return finish({ unchanged: true, changedAt: prev.changedAt });
  }

  // Load into a temp collection, then swap it in, so the dashboard never sees half the data.
  // Every run has its own one: the server and the office PC may sync at the same time.
  const old = (await db.listCollections({ name: /^scoring_tmp/ }, { nameOnly: true }).toArray()).map((c) => c.name).filter((n) => !(Number(n.split("_")[2]) > t0 - 3600_000));
  for (const n of old) await db.collection(n).drop().catch(() => {}); // left by a run that was stopped
  const tmp = db.collection(`${COL}_tmp_${t0}_${crypto.randomBytes(3).toString("hex")}`);
  const BATCH = 1000;
  try {
    for (let i = 0; i < docs.length; i += BATCH) {
      await tmp.insertMany(docs.slice(i, i + BATCH), { ordered: false });
      if ((i / BATCH) % 10 === 0) log(`Inserted ${Math.min(i + BATCH, docs.length)} / ${docs.length}`);
    }
    await tmp.createIndex({ "ACTIVE / NOT ACTIVE": 1 });
    await tmp.rename(COL, { dropTarget: true });
  } catch (e) {
    await tmp.drop().catch(() => {});
    throw e;
  }
  return finish();
}
