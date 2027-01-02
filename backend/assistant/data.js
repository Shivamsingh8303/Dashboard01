// Keeps the dashboard rows in memory, ready for the AI assistant, plus a compressed
// copy of the /getData reply. MongoDB is only read again when the data has changed.
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { promisify } from "node:util";
import { maySee } from "../access/rules.js";
import { readScoreRows } from "../scoreRows.js";
import { normalizeRow } from "../kpi.js";
import { config } from "./config.js";

const { BROTLI_PARAM_QUALITY } = zlib.constants, gunzip = promisify(zlib.gunzip);

// Compresses text piece by piece (off the main thread) and returns one buffer.
function packer(stream) {
  const parts = [];
  stream.on("data", (d) => parts.push(d));
  const done = once(stream, "end");
  done.catch(() => {}); // reported by finish()
  return {
    write: async (text) => { if (!stream.write(text)) await once(stream, "drain"); },
    finish: async () => { stream.end(); await done; return Buffer.concat(parts); },
    destroy: () => stream.destroy(),
  };
}

// The rows in memory, without the fields the assistant never uses. Equal texts and dates are stored once.
function compactor() {
  const seen = new Map();
  const share = (v) => { if (!seen.has(v)) seen.set(v, v); return seen.get(v); };
  const dates = new Map();
  return (raw) => {
    const { id, link, week, quarter, ...r } = normalizeRow(raw, 0);
    for (const k of ["name", "dept", "active", "monthYear", "year"]) r[k] = share(r[k]);
    if (!dates.has(raw.date)) dates.set(raw.date, r.date);
    r.date = dates.get(raw.date);
    return r;
  };
}

export function createStore(getDb, collectionName, readRows = readScoreRows, status = null) { // status: what an Admin set in the application, see employeeStatus.js
  const parts = new Map(); // version -> the rows of one department or person
  let state = null;     // { rows, asOf, version, loadedAt, reply: { br, gzip } }
  let running = null;   // load in progress
  let queued = null;    // one more load after it, shared by everyone who asked meanwhile
  let lastError = null;

  // Changes whenever a sync replaces the collection, even if its log entry is missing.
  async function readVersion() {
    const db = getDb();
    const [info, count, sync, set] = await Promise.all([
      db.listCollections({ name: collectionName }).next(),
      db.collection(collectionName).estimatedDocumentCount(),
      db.collection("sync_logs").find({ source: "sheet->scoring" }).sort({ finishedAt: -1 }).limit(1).next(),
      status?.version() ?? "",
    ]);
    return { version: `${info?.info?.uuid ?? ""}-${count}-${sync?.changedAt ?? sync?.finishedAt ?? ""}${set && `-${createHash("sha256").update(set).digest("hex").slice(0, 16)}`}`, syncedAt: sync?.finishedAt };
  }

  async function load() {
    const t0 = performance.now();
    const { version, syncedAt } = await readVersion(); // read first: a sync finishing mid-load is picked up next time
    if (state?.version.startsWith(`${version}@`) && Date.now() - state.loadedAt < config.maxAgeMs) { state.asOf = syncedAt || state.asOf; return; } // checked again, nothing new
    const loadedAt = Date.now(), fullVersion = `${version}@${loadedAt}`;
    const packers = [packer(zlib.createBrotliCompress({ params: { [BROTLI_PARAM_QUALITY]: 5 } })), packer(zlib.createGzip())];
    const rows = [], compact = compactor();
    try {
      let piece = `{"ok":true,"version":${JSON.stringify(fullVersion)},"rows":[`, first = true;
      const scores = getDb().collection(collectionName), source = readRows(scores, await status?.match(scores));
      for await (const raw of status ? status.apply(source) : source) {
        piece += (first ? "" : ",") + JSON.stringify(raw);
        first = false;
        const row = compact(raw);
        if (row.name) rows.push(row);
        if (piece.length > 256 * 1024) { await Promise.all(packers.map((p) => p.write(piece))); piece = ""; }
      }
      await Promise.all(packers.map((p) => p.write(piece + "]}")));
    } catch (e) {
      packers.forEach((p) => p.destroy());
      throw e;
    }
    const [br, gz] = await Promise.all(packers.map((p) => p.finish()));
    state = { rows, asOf: syncedAt || new Date(loadedAt).toISOString(), version: fullVersion, loadedAt, reply: { br, gzip: gz } };
    console.log(`[data] ${rows.length} rows ready: ${Math.round(performance.now() - t0)}ms, reply ${Math.round(br.length / 1024)} KB`);
  }

  function begin() {
    running = load()
      .then(() => { lastError = null; }, (e) => { lastError = e; console.error("[data] load failed:", e.message); }) // keep the old data
      .finally(() => { running = null; });
    return running;
  }
  // Resolves once the data is at least as new as this call.
  function refresh() {
    if (!running) return begin();
    return (queued ||= running.then(() => { queued = null; return refresh(); }));
  }

  return {
    get: () => state,
    refresh,
    start() {
      refresh();
      // Also catches syncs made outside this server (run.bat on the office PC).
      setInterval(refresh, config.syncCheckMs).unref();
    },
    // POST /getData. body.version = what the browser already has; body.fresh = check for newer data first.
    // see: whose rows (access/rules.js). Who may not see all gets a smaller answer, made from the same data.
    async handleGetData(req, res, see = { scope: "all" }) {
      try {
        if (!state) await (running || refresh());
        else if (req.body?.fresh) await refresh();
        if (!state) return res.json({ ok: false, error: lastError?.message || "Data is not ready yet." });
        if (see.scope !== "all") {
          const version = `${state.version}#${[see.scope, see.dept, see.employee].filter(Boolean).join("|")}`;
          if (req.body?.version === version) return res.json({ ok: true, unchanged: true, version });
          if (see.scope === "none") return res.json({ ok: true, version, rows: [] });
          if (!parts.has(version)) {
            const all = JSON.parse(await gunzip(state.reply.gzip));
            for (const k of parts.keys()) if (parts.size > 30 || !k.startsWith(state.version)) parts.delete(k);
            parts.set(version, all.rows.filter((r) => maySee(see, r.name, r.dept)));
          }
          return res.set("Cache-Control", "no-store").json({ ok: true, version, rows: parts.get(version) });
        }
        if (req.body?.version && req.body.version === state.version) return res.json({ ok: true, unchanged: true, version: state.version });
        const type = req.acceptsEncodings("br", "gzip");
        res.set({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Accept-Encoding" });
        if (!type) return res.end(zlib.gunzipSync(state.reply.gzip));
        res.set("Content-Encoding", type).end(state.reply[type]);
      } catch (e) {
        res.json({ ok: false, error: e.message });
      }
    },
  };
}
