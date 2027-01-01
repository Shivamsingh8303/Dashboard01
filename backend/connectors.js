// Connectors page: what the dashboard is connected to, and whether each connection works right now.
// Every state comes from a real try. Nothing is changed, and no key or password is ever sent out.
import { google } from "googleapis";
import { SHEET_ID, googleAuth } from "./sheetSync.js";
import { config as correction } from "./correction/config.js";
import { config as ai } from "./assistant/config.js";

const SYSTEMS_SHEET = "1vb3cFYqx3GYUDhJK7AZZF8Ty5HFlgcHH0XLZuFKmDuY"; // System Creation FMS
const KEEP = 60_000, WAIT = 15_000;
const sheetUrl = (id) => `https://docs.google.com/spreadsheets/d/${id}/edit`;

function whyNot(e) {
  const c = Number(e.code || e.status || e.response?.status);
  if (c === 403 || c === 404) return "Not shared with the dashboard's Google account.";
  if (c === 429) return "Google is busy right now. Check again in a minute.";
  return "It did not answer. Check again in a minute.";
}
let api = null;
const openSheet = async (spreadsheetId) => (await (api ||= google.sheets({ version: "v4", auth: googleAuth() })).spreadsheets.get({ spreadsheetId, fields: "properties.title" }, { timeout: WAIT })).data.properties.title;
// Asks only for the description of the model: free, and it does not count as a question.
async function tryGemini(key) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${ai.models.fast.name}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(WAIT) });
  if (!r.ok) throw Object.assign(new Error(`Gemini ${r.status}`), { gemini: r.status });
}

export function createConnectors({ getDb, getSync, fms, account = "", geminiKey = () => process.env.GEMINI_API_KEY, sheet = openSheet, gemini = tryGemini, now = Date.now, log = console }) {
  // One that fails or hangs never stops the others.
  const attempt = async (base, work) => {
    let timer;
    try {
      const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("no answer")), WAIT + 3000); });
      return { ...base, state: "ok", ...(await Promise.race([work(), late])) };
    } catch (e) {
      log.error(`[connectors] ${base.id}:`, e.message);
      return { ...base, state: "problem", detail: e.say || whyNot(e) };
    } finally { clearTimeout(timer); }
  };
  const checks = [
    () => attempt({ id: "scoring", url: sheetUrl(SHEET_ID) }, async () => {
      const [title, sync] = await Promise.all([sheet(SHEET_ID), getSync()]);
      return { title, at: sync?.last?.finishedAt || null, rows: sync?.last?.rows ?? null, ...(sync?.lastError && { state: "problem", detail: "The sheet opens, but the last sync failed. Press Sync Now." }) };
    }),
    () => attempt({ id: "fms", url: sheetUrl(SYSTEMS_SHEET) }, async () => {
      const [title, list] = await Promise.all([sheet(SYSTEMS_SHEET), fms.list()]), own = [...new Map(list.filter((s) => s.sheet).map((s) => [s.url || s.id, s])).values()], failed = own.filter((s) => s.error || !s.readAt);
      return { title, at: fms.status().readAt, reading: !!fms.status().reading, total: own.length, read: own.filter((s) => s.readAt && !s.error).length, failed: failed.map((s) => ({ name: s.name, why: s.error || "Not read yet. It may not be shared with the dashboard.", url: s.url })), ...(failed.length && { state: "part" }) };
    }),
    () => attempt({ id: "correction", url: sheetUrl(correction.spreadsheetId) }, async () => ({ title: await sheet(correction.spreadsheetId) })),
    () => attempt({ id: "transfer", url: sheetUrl(correction.transferSpreadsheetId) }, async () => ({ title: await sheet(correction.transferSpreadsheetId) })),
    () => attempt({ id: "erp" }, async () => { // the ERP is inside the office: its PC sends the totals every 30 minutes
      const sent = await getDb().collection("erpMeta").findOne({ _id: "sync" });
      if (!sent?.at) return { state: "off", detail: "The office PC has not sent anything yet." };
      return { at: sent.at, ...(now() - Date.parse(sent.at) > 2 * 3600_000 && { state: "problem", detail: "Nothing new came for more than 2 hours. Check that the office PC is on." }) };
    }),
    () => attempt({ id: "database" }, async () => { const t = now(); await getDb().command({ ping: 1 }); return { ms: now() - t }; }),
    () => attempt({ id: "gemini" }, async () => {
      if (!geminiKey()) return { state: "off", detail: "No key is set on the server." };
      try { await gemini(geminiKey()); } catch (e) {
        if (!e.gemini) throw e;
        e.say = e.gemini === 429 ? "The free limit is used up for now." : e.gemini === 404 ? "The key works, but the model was not found." : [400, 401, 403].includes(e.gemini) ? "Google did not accept the key." : "Gemini did not answer. Check again in a minute.";
        throw e;
      }
      return { model: ai.models.fast.name };
    }),
    () => attempt({ id: "form" }, async () => ({ saved: await getDb().collection(process.env.ASSESS_COLLECTION || "assessments").estimatedDocumentCount() })),
  ];
  let kept = null, running = null;
  return async (fresh) => {
    if (kept && now() - Date.parse(kept.at) < (fresh ? 5000 : KEEP)) return kept;
    return (running ||= Promise.all(checks.map((c) => c())).then((list) => (kept = { at: new Date(now()).toISOString(), account, list })).finally(() => { running = null; }));
  };
}

export default function registerConnectorRoutes(app, { adminOnly, ...parts }) {
  const check = createConnectors(parts);
  app.post("/connectors", adminOnly, async (req, res) => {
    try { res.json({ ok: true, ...(await check(req.body?.fresh === true)) }); } catch (e) {
      console.error("[connectors]", e.message);
      res.status(500).json({ ok: false, error: "The connections could not be checked. Try again." });
    }
  });
}
