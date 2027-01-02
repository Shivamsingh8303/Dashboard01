import 'dotenv/config';
import express from "express";
import cors from "cors";
import { MongoClient } from "mongodb";
import compression from "compression";
import { registerAssessmentRoutes } from "./assessments.js";
import registerErpRoutes from "./erp/route.js";
import registerConnectorRoutes from "./connectors.js";
import registerEmployeeStatusRoutes, { createEmployeeStatus } from "./employeeStatus.js";
import registerEmployeeEmailRoutes from "./employeeEmails.js";
import { syncSheetToMongo, googleAccount } from "./sheetSync.js";
import registerDepartmentSystemRoutes, { rolledOut } from "./departmentSystems.js";
import registerFmsRoutes from "./fms/route.js";
import { createStore } from "./assistant/data.js";
import registerAssistantRoutes from "./assistant/route.js";
import registerCorrectionRoutes from "./correction/route.js";
import { createCorrectionStore } from "./correction/store.js";
import registerDoerReportRoutes from "./doerReport.js";
import registerPendingTaskRoutes from "./pendingTasks.js";
import registerWorkRoutes from "./work/route.js";
import registerUserRoutes, { adminOnly, loggedIn, registerLogin } from "./users.js";
import { createAccess } from "./access/store.js";
import { maySee } from "./access/rules.js";
import registerAccessRoutes from "./access/route.js";
import registerBotRoutes from "./bot.js";
import { hashOldPasswords, hashPassword } from "./password.js";

/* ----------------------------------------------------------------
   CONFIG — set these as environment variables in production.
   MONGO_URI: your Atlas connection string (with password)
----------------------------------------------------------------- */
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error("❌ MONGO_URI is missing. Create a .env file with MONGO_URI=...");
  process.exit(1);
}
const DB_NAME = "autoscore";
const SCORES_COL = "scoring"; // your imported sheet data
const USERS_COL = "users";   // login/admin accounts

const PORT = process.env.PORT || 3000;

const app = express();
app.use(compression());

const allowedOrigins = [
  "https://dashboard01-seven.vercel.app",
  "http://localhost:5173",
];

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests without an Origin header
    // e.g. Postman, server-to-server requests
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    // Local dev on any port (localhost / 127.0.0.1) and Vercel preview deploys
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        /^https:\/\/dashboard01-[a-z0-9-]+\.vercel\.app$/.test(origin)) {
      return callback(null, true);
    }

    console.warn("CORS blocked origin:", origin);
    return callback(null, false);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.options("*", cors());

// Before express.json: files for the bot pass through as they are.
registerBotRoutes(app, {
  user: (token) => correctionStore.user(token), may: (...a) => access.may(...a),
  target: (process.env.BOT_URL || "https://bsm-automation-bot-mfgd.onrender.com").replace(/\/$/, ""), email: process.env.BOT_EMAIL, password: process.env.BOT_PASSWORD,
});

app.use(express.json({ limit: "20mb" }));
const client = new MongoClient(MONGO_URI, {
  compressors: ["zstd"],
  maxPoolSize: 20,
});
let db;
const employeeStatus = createEmployeeStatus(() => db); // Active / Inactive set by an Admin
registerAssessmentRoutes(app, client, DB_NAME, SCORES_COL, employeeStatus.match); // employee form -> MongoDB "assessments"
const dataStore = createStore(() => db, SCORES_COL, undefined, employeeStatus);
const correctionStore = createCorrectionStore(() => db, USERS_COL, () => (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, ""));
const access = createAccess(() => db, USERS_COL); // roles, systems and who may do what
registerAccessRoutes(app, { store: correctionStore, access, getSystems: rolledOut, getUsers: () => db.collection(USERS_COL) });
const catalog = async () => access.catalog(await rolledOut()); // the sheet's systems, with what was changed in Systems Master
const guard = loggedIn(correctionStore); // everything below needs a login
const mayName = async (user, name) => { // may this person see the scores of `name`?
  const see = await access.see(user);
  return see.scope === "all" || maySee(see, name, dataStore.get()?.rows.find((r) => r.name === name)?.dept);
};
registerAssistantRoutes(app, dataStore, { getFms: () => fmsStore.list(), guard: [guard, async (req, res, next) => { // AI chat (read-only): it answers from all scores
  const see = await access.see(req.user).catch(() => ({}));
  return see.scope === "all" ? next() : res.status(403).json({ ok: false, error: "The chat answers from all scores, so it is only for people who may see all scores." });
}] });
registerCorrectionRoutes(app, correctionStore); // Correction page: reads and changes the task sheet, login needed
registerEmployeeEmailRoutes(app, () => db, adminOnly(correctionStore)); // names and email addresses, Admin login needed
registerEmployeeStatusRoutes(app, { getDb: () => db, status: employeeStatus, adminOnly: adminOnly(correctionStore), refresh: () => dataStore.refresh() });
registerLogin(app, () => db.collection(USERS_COL), correctionStore, undefined, (...a) => access.record(...a));
registerUserRoutes(app, () => db.collection(USERS_COL), correctionStore, access, (name) => doerSheets.isDoer(name)); // user management, Admin login needed
registerWorkRoutes(app, { store: correctionStore, access, getSystems: async () => (await catalog()).filter((s) => s.id), account: await googleAccount(), log: (entry) => db.collection("workLog").insertOne(entry) }); // work in a Checklist or FMS
const doerSheets = { // the doer's own sheet, read-only
  isDoer: (name) => !!dataStore.get()?.rows.some((r) => r.name === name),
  findLink: async (name) => (await db.collection(SCORES_COL).findOne({ "Person Name": { $in: [name, new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`)] }, Link: /^https?:/ }, { projection: { Link: 1 } }))?.Link,
};
registerDoerReportRoutes(app, { ...doerSheets, guard, mayName }); // Employee Performance -> one doer's work, sheet by sheet
registerPendingTaskRoutes(app, { ...doerSheets, guard, mayName }); // Leaderboard -> the single pending tasks of one doer
const fmsStore = registerFmsRoutes(app, { user: (token) => correctionStore.user(token), numbers: access.numbers, getSystems: catalog, getEmployees: () => dataStore.get()?.rows || [], collection: () => db.collection("fmsData") }); // FMS pages: every system's jobs, read from its own sheet
registerDepartmentSystemRoutes(app, { guard, catalog, numbers: access.numbers }); // Department Score -> rolled-out systems (System Details sheet, read-only)

/* ----------------------------------------------------------------
   DATA ENDPOINT — feeds the whole dashboard
   Served from memory; MongoDB is read once per sync (see assistant/data.js).
   The row query itself is in scoreRows.js.
----------------------------------------------------------------- */
app.post("/getData", guard, async (req, res) => {
  try { await dataStore.handleGetData(req, res, await access.see(req.user)); }
  catch (e) { console.error("getData:", e.message); res.json({ ok: false, error: "The data could not be loaded. Try again." }); }
});

/* ----------------------------------------------------------------
   SHEET SYNC — "Sync Now" button (Admin) + automatic sync
   Google Sheet DATA!A:R -> autoscore.scoring (see sheetSync.js)
----------------------------------------------------------------- */
const SYNC_COOLDOWN_MS = 2 * 60 * 1000;
const SYNC_INTERVAL_HOURS = Number(process.env.SYNC_INTERVAL_HOURS ?? 3); // 0 = off
const syncState = { running: false, startedAt: null, by: null, last: null, lastError: null, message: "" };

async function runSheetSync(by) {
  if (syncState.running) return false;
  Object.assign(syncState, { running: true, startedAt: new Date().toISOString(), by, lastError: null, message: "Starting…" });
  try {
    syncState.last = await syncSheetToMongo(client, { log: (m) => { syncState.message = m; console.log("[sync]", m); } });
  } catch (e) {
    syncState.lastError = e.message;
    console.error("[sync] failed:", e.message);
  } finally {
    syncState.running = false;
  }
  dataStore.refresh(); // new data for the dashboard and the AI chat
  return true;
}

app.post("/syncSheet", adminOnly(correctionStore), async (req, res) => {
  try {
    if (syncState.running) return res.json({ ok: true, alreadyRunning: true, status: syncState });
    const lastEnd = syncState.last?.finishedAt ? Date.parse(syncState.last.finishedAt) : 0;
    if (Date.now() - lastEnd < SYNC_COOLDOWN_MS)
      return res.json({ ok: false, error: "Data was synced less than 2 minutes ago. Please wait a moment." });
    runSheetSync(req.admin.username); // runs in the background; poll /syncStatus
    res.json({ ok: true, started: true, status: syncState });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

async function syncStatus() {
  if (!syncState.running) { // the office PC syncs too, so the log knows best
    const prev = await db.collection("sync_logs").find({ source: "sheet->scoring" }).sort({ finishedAt: -1 }).limit(1).next();
    if (prev) { delete prev._id; delete prev.hash; syncState.last = prev; }
  }
  return syncState;
}
registerErpRoutes(app, { adminOnly: adminOnly(correctionStore), getDb: () => db }); // ERP page, from the totals the office PC sends
registerConnectorRoutes(app, { adminOnly: adminOnly(correctionStore), getDb: () => db, getSync: syncStatus, fms: fmsStore, account: await googleAccount() }); // Connectors page

app.post("/syncStatus", guard, async (req, res) => {
  try {
    res.json({ ok: true, status: await syncStatus() });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

/* ----------------------------------------------------------------
   HEALTH CHECK + STARTUP
----------------------------------------------------------------- */
app.get("/", (req, res) => res.send("Scoring backend is running."));

async function seedAdmin() {
  // With no users yet, create the first admin. Its password comes from the environment, never from the code.
  if (await db.collection(USERS_COL).countDocuments()) return;
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return console.warn("There are no users. Set ADMIN_PASSWORD and restart to create the first admin.");
  await db.collection(USERS_COL).insertOne({
    fullName: "Administrator", email: "admin@company.com", mobile: "0000000000",
    username: "admin", password: await hashPassword(password), role: "Owner", status: "Active",
    createdDate: new Date().toISOString(), lastLogin: "",
  });
  console.log("Created the first admin. Username: admin");
}

async function ensureIndexes() {
  // Makes the $match in /getData an index scan instead of a full collection scan.
  await db.collection(SCORES_COL).createIndex({ "ACTIVE / NOT ACTIVE": 1 });
  await db.collection(USERS_COL).createIndex({ username: 1 }, { unique: true });
  await db.collection("employeeStatus").createIndex({ key: 1 }, { unique: true });
}

client.connect().then(async () => {
  db = client.db(DB_NAME);
  await seedAdmin();
  const hashed = await hashOldPasswords(db.collection(USERS_COL));
  if (hashed) console.log(`Passwords hashed: ${hashed}`);
  await ensureIndexes();
  await access.prepare();
  dataStore.start(); // loads in the background
  app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
  if (!await db.collection("employeeList").findOne({ _id: "list" })) runSheetSync("auto"); // the Doers page needs its first list
  if (SYNC_INTERVAL_HOURS > 0) {
    setInterval(() => runSheetSync("auto"), SYNC_INTERVAL_HOURS * 3600 * 1000);
    console.log(`Auto sheet sync every ${SYNC_INTERVAL_HOURS}h`);
  }
}).catch((e) => {
  console.error("Mongo connection failed:", e.message);
});