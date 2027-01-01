# Scoring Dashboard — Node.js + MongoDB Backend

This backend replaces the old Google Apps Script. It serves your React
dashboard with data from MongoDB Atlas.

## 1. Install
```bash
npm install
```

## 2. Set your MongoDB connection string
Either edit MONGO_URI at the top of index.js, OR set an environment variable:

```bash
# Windows (PowerShell)
$env:MONGO_URI="mongodb+srv://USER:PASS@cluster0.vigjb5y.mongodb.net/?retryWrites=true&w=majority"

# Mac/Linux
export MONGO_URI="mongodb+srv://USER:PASS@cluster0.vigjb5y.mongodb.net/?retryWrites=true&w=majority"
```

Replace USER and PASS with your Atlas database user + password.

## 3. Run
```bash
npm start
```
You should see: "Backend running on port 3000"
With no users yet, set `ADMIN_PASSWORD` in `.env` first. It then creates:
  username: admin
  password: the ADMIN_PASSWORD you chose

## 4. Point the React app at this backend
In your React project, create a file `.env` with:
```
VITE_API_URL=http://localhost:3000
```
Then restart your React dev server.

## Endpoints (all POST, JSON)
- /getData        -> { ok, rows: [...] }   (feeds the whole dashboard)
- /getDoerReport  -> { ok, sheets, total } (one doer's work per sheet: "Performance-Daily" of the doer's own sheet, kept 5 minutes)
- /loginUser      -> { ok, user, token }

These need `Authorization: Bearer <token>` of an active Admin (also /syncSheet):
- /listUsers      -> { ok, users }
- /createUser     -> { ok }
- /updateUser     -> { ok }
- /setUserStatus  -> { ok }
- /deleteUser     -> { ok }
- /getEmployeeEmails, /saveEmployeeEmails
- /erp { from, to, master } -> daily production and lot inward of the ERP, from `erpDaily`. `erp/sync.js` fills it on an
  office PC every 30 minutes (Windows task "ERP sync (30 min)"); it needs ERP_SERVER, ERP_USER, ERP_PASSWORD in `.env`
- /connectors -> { ok, at, account, list } (tries every connection, see `connectors.js`)
- /doers -> { ok, list } (every doer, Inactive too), /setEmployeeStatus { name, status } (kept in `employeeStatus`; the Google Sheet is not changed)

## IMPORTANT — field mapping
Your imported `scores` collection uses the sheet's original column names
(e.g. "Person Name", "SCORING"). The toFrontendRow() function in index.js
maps those to what the React app expects. If your column names differ,
edit toFrontendRow() to match.

## Note on the "Date" column
In your import, the "Date" field came in as a day number (1, 2, 3...),
while "From" / "To" held the real dates ("01/04/2024"). The mapper falls
back to "From" for the real date. Adjust if needed.

## Security note
Passwords are stored hashed with scrypt (`password.js`). Older readable ones are hashed when the server starts.
After 5 wrong passwords for one name from one address, the login waits 15 minutes (kept in memory, so a restart clears it).
There is no open sign-up: accounts are made by an Admin.

## Assistant: systems and "how it works" answers

- `assistant/systems.js` reads the "System Details" tab of System Creation FMS live (cached for 5 minutes, read-only). It covers every FMS, checklist and system: status, people, score, pending and late work. Google credentials are the same as for the sheet sync.
- `assistant/systemsQuick.js` answers common questions about systems without an AI call. Unclear questions go to Gemini, which can call `getSystems`, `getSystemDetail` and `getGuide`.
- `assistant/knowledge.js` holds the explanations of scoring, the master sheet, FMS structure and system steps. Update it when a sheet's structure changes.
- Score answers come from the last sheet sync. If it is more than 6 hours old, the answer says so.
- `GEMINI_API_KEY` is needed for free-form questions. Without it, only the common questions work.

- `assistant/report.js` builds the performance report (total score, table, reasons, actions, dashboard) for a doer, a department or everyone, without an AI call. Rating uses 100 + score: 90+ Excellent, 75+ Good, 60+ Average, below that Poor. Work planned after the last sheet sync is not counted. `POST /assistant/report` serves the filters inside the dashboard.

## Assistant: voices, chat history, connectors and plugins

- Voices: `frontend/src/assistant/voice.js` has four personas (Arjun, Kabir, Meera, Anaya) that use the voices of the browser. If a language has no voice of that gender, another one is used in a changed tone and the Voice tab says so.
- History: `history.js` saves up to 50 chats per dashboard user in the browser's localStorage. Nothing is saved on the server.
- Connectors: `GET /assistant/connectors` gives the real state of Scoring data, System Details and Gemini. The chat sends the ones switched off as `off`, and `route.js` then does not use them.
- Plugins: listed in `modules.js`. Each adds buttons and `/` commands. A new command must be a question the assistant can answer.

## Work in a Checklist or FMS from the dashboard

- `POST /work/call { fn, args }` with `openSystem`, `listRows`, `saveRow`, `saveStep` or `shareAddress` (`work/`). It needs a login and "Can work in systems" (User Management); an Admin always may.
- Only spreadsheets of the "System Details" list, and only tabs with Planned, Actual and Status. The owner must share the sheet as Editor with the Google account of the sheet sync.
- Cells with a formula, Actual, Task ID, Timestamp and Time Delay cannot be changed. In a checklist, setting Status fills Actual with the current time. A row that changed meanwhile is refused.
- Every change is saved in the `workLog` collection: who, when, which cell, old and new value.

## Sheet sync every 30 minutes

- The Windows task "Dashboard sheet sync (30 min)" on the office PC runs `node sync.cjs`. The output of the last run is in `backend/sync-last.log`; every run that finished is in `sync_logs`.
- When the sheet has not changed, nothing is written (`unchanged: true`). `changedAt` is the time of the last real change.
- The server also has `SYNC_INTERVAL_HOURS` (default 3), but a server that sleeps or restarts does not reach it.
