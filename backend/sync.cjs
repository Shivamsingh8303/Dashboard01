// Google Sheet (DATA!A:R) -> MongoDB autoscore.scoring
// Columns A..R: Date, Person Name, Department, Post, From, To, Planned, Actual,
// Late, On time, Pending, SCORING, Week, Month & Year, Quarter,
// ACTIVE / NOT ACTIVE, Year, Link
//
// MONGO_URI is read from backend/.env (never hard-code the password here).
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const { google } = require("googleapis");
const { MongoClient } = require("mongodb");

const SHEET_ID = "1OUGIjQle3Gx1cQcRJZ4a6UpsxfRK0xUGJoT889LSpOM";
const RANGE = "DATA!A1:R";
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error("MONGO_URI is missing. Add it to backend/.env");
  process.exit(1);
}

// Find a column by its header text; fall back to the known position.
function colIndex(headers, match, fallback) {
  const i = headers.findIndex((h) => h && match(String(h).trim().toUpperCase()));
  return i === -1 ? fallback : i;
}

async function main() {
  const auth = new google.auth.GoogleAuth({
    keyFile: path.join(__dirname, "credentials.json"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  const sheets = google.sheets({ version: "v4", auth });

  const res = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: RANGE });
  const rows = res.data.values || [];
  if (!rows.length) throw new Error(`No data found in ${RANGE}`);
  const headers = rows[0].map((h) => String(h || "").trim());

  const nameIdx = colIndex(headers, (h) => h === "PERSON NAME", 1);         // column B
  const statusIdx = colIndex(headers, (h) => h.includes("ACTIVE"), 15);     // column P
  const linkIdx = colIndex(headers, (h) => h === "LINK", 17);               // column R
  console.log(`Columns: ${headers.length} | Name=${nameIdx} Status=${statusIdx} Link=${linkIdx}`);

  const docs = rows.slice(1)
    .filter((r) => {
      if (!String(r[nameIdx] || "").trim()) return false;                   // must have Person Name
      const status = String(r[statusIdx] || "").trim().toUpperCase();
      return status === "ACTIVE" || status === "#N/A";                      // keep Active + #N/A only
    })
    .map((r) => {
      const doc = {};
      headers.forEach((h, i) => { if (h) doc[h] = r[i] || null; });
      return doc;
    });

  console.log(`Rows to sync: ${docs.length}`);
  if (!docs.length) throw new Error("0 rows to sync - aborting so the existing data is not wiped.");

  const client = new MongoClient(MONGO_URI);
  await client.connect();
  try {
    const col = client.db("autoscore").collection("scoring");
    await col.deleteMany({});

    const BATCH = 1000;
    for (let i = 0; i < docs.length; i += BATCH) {
      await col.insertMany(docs.slice(i, i + BATCH));
      console.log(`Inserted ${Math.min(i + BATCH, docs.length)} / ${docs.length}`);
    }
  } finally {
    await client.close();
  }
  console.log("Done!");
}

main().catch((e) => {
  console.error("Sync failed:", e.message);
  process.exit(1);
});
