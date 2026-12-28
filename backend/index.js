import 'dotenv/config';
import express from "express";
import cors from "cors";
import { MongoClient } from "mongodb";
import compression from "compression";
import { registerAssessmentRoutes } from "./assessments.js";
import registerEmployeeEmailRoutes from "./employeeEmails.js";
import { syncSheetToMongo } from "./sheetSync.js";
import registerDepartmentSystemRoutes from "./departmentSystems.js";
import { createStore } from "./assistant/data.js";
import registerAssistantRoutes from "./assistant/route.js";
import registerCorrectionRoutes from "./correction/route.js";
import { createCorrectionStore } from "./correction/store.js";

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

app.use(express.json({ limit: "20mb" }));
const client = new MongoClient(MONGO_URI, {
  compressors: ["zstd"],
  maxPoolSize: 20,
});
let db;
registerEmployeeEmailRoutes(app, () => db);
registerAssessmentRoutes(app, client, DB_NAME, SCORES_COL); // employee form -> MongoDB "assessments"
const dataStore = createStore(() => db, SCORES_COL);
registerAssistantRoutes(app, dataStore); // AI chat (read-only)
const correctionStore = createCorrectionStore(() => db, USERS_COL, () => (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, ""));
registerCorrectionRoutes(app, correctionStore); // Correction page: reads and changes the task sheet, login needed
registerDepartmentSystemRoutes(app); // Department Score -> rolled-out systems (System Details sheet, read-only)

/* ----------------------------------------------------------------
   HELPERS
----------------------------------------------------------------- */
// Strip Mongo internals before sending a user object to the frontend.
function safeUser(u) {
  if (!u) return null;
  return {
    fullName: u.fullName || "",
    email: u.email || "",
    mobile: u.mobile || "",
    username: u.username || "",
    role: u.role || "Employee",
    status: u.status || "Active",
    dept: u.dept || "",
  };
}

/* ----------------------------------------------------------------
   DATA ENDPOINT — feeds the whole dashboard
   Served from memory; MongoDB is read once per sync (see assistant/data.js).
   The row query itself is in scoreRows.js.
----------------------------------------------------------------- */
app.post("/getData", (req, res) => dataStore.handleGetData(req, res));

/* ----------------------------------------------------------------
   AUTH ENDPOINTS
   NOTE: passwords here are stored/compared as PLAIN TEXT to match the
   simple Google Sheet setup. For real production, hash with bcrypt.
----------------------------------------------------------------- */
app.post("/loginUser", async (req, res) => {
  try {
    const { loginId, password } = req.body;
    const id = String(loginId || "").trim();
    const user = await db.collection(USERS_COL).findOne({
      $or: [{ username: id }, { email: id }],
    });
    if (!user) return res.json({ ok: false, error: "User not found." });
    if (String(user.status).toLowerCase() === "blocked")
      return res.json({ ok: false, error: "Account is blocked." });
    if (String(user.password) !== String(password))
      return res.json({ ok: false, error: "Invalid credentials." });

    await db.collection(USERS_COL).updateOne(
      { username: user.username },
      { $set: { lastLogin: new Date().toISOString() } }
    );
    const token = await correctionStore.login(user.username).catch((e) => { console.error("[correction] login:", e.message); return ""; });
    res.json({ ok: true, user: safeUser(user), token });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.post("/registerUser", async (req, res) => {
  try {
    const { fullName, email, mobile, username, password } = req.body;
    const exists = await db.collection(USERS_COL).findOne({
      $or: [{ username }, { email }],
    });
    if (exists) return res.json({ ok: false, error: "Username or email already taken." });

    await db.collection(USERS_COL).insertOne({
      fullName, email, mobile, username, password,
      role: "Employee", status: "Active",
      createdDate: new Date().toISOString(), lastLogin: "",
    });
    res.json({ ok: true });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

/* ----------------------------------------------------------------
   ADMIN — user management
----------------------------------------------------------------- */
app.post("/listUsers", async (req, res) => {
  try {
    const users = await db.collection(USERS_COL).find({}).toArray();
    res.json({ ok: true, users: users.map(safeUser) });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.post("/createUser", async (req, res) => {
  try {
    const { fullName, email, mobile, username, password, role, status } = req.body;
    const exists = await db.collection(USERS_COL).findOne({ username });
    if (exists) return res.json({ ok: false, error: "Username already exists." });
    await db.collection(USERS_COL).insertOne({
      fullName, email, mobile, username,
      password: password || "changeme",
      role: role || "Employee", status: status || "Active",
      createdDate: new Date().toISOString(), lastLogin: "",
    });
    res.json({ ok: true });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.post("/updateUser", async (req, res) => {
  try {
    const { fullName, email, mobile, username, password, role, status } = req.body;
    const set = { fullName, email, mobile, role, status };
    if (password) set.password = password; // only overwrite if provided
    const r = await db.collection(USERS_COL).updateOne({ username }, { $set: set });
    if (!r.matchedCount) return res.json({ ok: false, error: "User not found." });
    res.json({ ok: true });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.post("/setUserStatus", async (req, res) => {
  try {
    const { username, status } = req.body;
    const r = await db.collection(USERS_COL).updateOne({ username }, { $set: { status } });
    if (!r.matchedCount) return res.json({ ok: false, error: "User not found." });
    res.json({ ok: true });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.post("/deleteUser", async (req, res) => {
  try {
    const { username } = req.body;
    const r = await db.collection(USERS_COL).deleteOne({ username });
    if (!r.deletedCount) return res.json({ ok: false, error: "User not found." });
    res.json({ ok: true });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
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

app.post("/syncSheet", async (req, res) => {
  try {
    const username = String(req.body?.username || "").trim();
    const u = username && await db.collection(USERS_COL).findOne({ username });
    if (!u || String(u.role).toLowerCase() !== "admin" || String(u.status).toLowerCase() === "blocked")
      return res.json({ ok: false, error: "Only an Admin can run the sync." });
    if (syncState.running) return res.json({ ok: true, alreadyRunning: true, status: syncState });
    const lastEnd = syncState.last?.finishedAt ? Date.parse(syncState.last.finishedAt) : 0;
    if (Date.now() - lastEnd < SYNC_COOLDOWN_MS)
      return res.json({ ok: false, error: "Data was synced less than 2 minutes ago. Please wait a moment." });
    runSheetSync(username); // runs in the background; poll /syncStatus
    res.json({ ok: true, started: true, status: syncState });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.post("/syncStatus", async (req, res) => {
  try {
    if (!syncState.last && !syncState.running) {
      const prev = await db.collection("sync_logs").find({ source: "sheet->scoring" }).sort({ finishedAt: -1 }).limit(1).next();
      if (prev) { delete prev._id; syncState.last = prev; }
    }
    res.json({ ok: true, status: syncState });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

/* ----------------------------------------------------------------
   HEALTH CHECK + STARTUP
----------------------------------------------------------------- */
app.get("/", (req, res) => res.send("Scoring backend is running."));

async function seedAdmin() {
  // Create a default admin the first time so you can log in.
  const count = await db.collection(USERS_COL).countDocuments();
  if (count === 0) {
    await db.collection(USERS_COL).insertOne({
      fullName: "Administrator", email: "admin@company.com", mobile: "0000000000",
      username: "admin", password: "admin123", role: "Admin", status: "Active",
      createdDate: new Date().toISOString(), lastLogin: "",
    });
    console.log("Seeded default admin → username: admin / password: admin123");
  }
}

async function ensureIndexes() {
  // Makes the $match in /getData an index scan instead of a full collection scan.
  await db.collection(SCORES_COL).createIndex({ "ACTIVE / NOT ACTIVE": 1 });
  await db.collection(USERS_COL).createIndex({ username: 1 }, { unique: true });
}

client.connect().then(async () => {
  db = client.db(DB_NAME);
  await seedAdmin();
  await ensureIndexes();
  dataStore.start(); // loads in the background
  app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
  if (SYNC_INTERVAL_HOURS > 0) {
    setInterval(() => runSheetSync("auto"), SYNC_INTERVAL_HOURS * 3600 * 1000);
    console.log(`Auto sheet sync every ${SYNC_INTERVAL_HOURS}h`);
  }
}).catch((e) => {
  console.error("Mongo connection failed:", e.message);
});