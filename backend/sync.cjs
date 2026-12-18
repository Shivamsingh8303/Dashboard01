// Manual / scheduled sync from this PC (run.bat):  node sync.cjs [--dry-run]
// Google Sheet DATA!A:R -> MongoDB autoscore.scoring. The logic lives in sheetSync.js,
// which the server's "Sync Now" button uses too.
// MONGO_URI is read from backend/.env (never hard-code the password here).
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
const { MongoClient } = require("mongodb");

const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
  console.error("MONGO_URI is missing. Add it to backend/.env");
  process.exit(1);
}

(async () => {
  const { syncSheetToMongo } = await import("./sheetSync.js");
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  try {
    const r = await syncSheetToMongo(client, { dryRun: process.argv.includes("--dry-run") });
    if (r.dryRun) console.log("DRY RUN - nothing written.");
  } finally {
    await client.close();
  }
})().catch((e) => {
  console.error("Sync failed:", e.message);
  process.exit(1);
});
