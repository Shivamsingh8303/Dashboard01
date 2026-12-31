// Keeps the jobs of every system in memory, saved in MongoDB ("fmsData") so a restart does not need the sheets again.
// The sheets are read one after another, slowly: Google allows about 60 reads a minute for everything the dashboard does.
import crypto from "node:crypto";
import { planIsOld, readPlan, readSystem } from "./reader.js";

const FRESH = 30 * 60_000, GAP = 1500, AGAIN = 3 * 60_000;
const pack = (a) => Buffer.from(Int32Array.from(a).buffer);
export const unpack = (b) => { const v = b?.buffer && b.position != null ? b.buffer.subarray(0, b.position) : b; const c = Uint8Array.from(v || []); return new Int32Array(c.buffer, 0, c.length >> 2); };
const why = (e) => { const c = Number(e.code || e.status || e.response?.status); return c === 403 || c === 404 ? "Not shared with the dashboard. Share the sheet as Viewer or Editor with its Gmail." : c === 429 ? "Google was busy. It is read again next time." : "The sheet could not be read."; };

export function createFmsStore({ getSystems, getSheets, collection, now = Date.now, gap = GAP, log = console }) {
  const kept = new Map(); // id -> data
  let loaded = null, running = null, progress = null, finished = 0, next = 0, asked = 0;

  const ask = async (work) => {
    for (let k = 0; ; k++) {
      const at = Math.max(next, Date.now()); next = at + gap;
      await new Promise((r) => setTimeout(r, at - Date.now()));
      try { return (await work(getSheets().spreadsheets, { timeout: 60_000 })).data; } catch (e) {
        if (Number(e.code || e.status) !== 429 || k > 1) throw e;
        next = Date.now() + 20_000 * (gap ? 1 : 0);
      }
    }
  };
  const load = () => (loaded ||= (async () => {
    const c = collection();
    for await (const d of c.find({ _id: { $ne: "settings" }, jobs: { $exists: true } })) kept.set(d._id, { ...d, jobs: unpack(d.jobs), work: unpack(d.work) });
    finished = Math.max(0, ...[...kept.values()].map((d) => d.triedAt || 0));
  })().catch((e) => { loaded = null; throw e; }));

  async function readOne(sys) {
    const old = kept.get(sys.id), at = now();
    try {
      const plan = planIsOld(old?.plan, at) ? await readPlan(ask, sys.id, at) : old.plan;
      const r = await readSystem(ask, sys.id, plan), d = { plan, own: r.own, problem: r.problem, stages: r.work.stages, doers: r.work.doers, jobs: Int32Array.from(r.jobs), work: Int32Array.from(r.work.jobs), error: "", readAt: at, triedAt: at };
      const saved = { ...d, jobs: pack(d.jobs), work: pack(d.work) }, hash = crypto.createHash("sha1").update(saved.jobs).update(saved.work).update(JSON.stringify([d.own, d.problem, d.stages, d.doers, plan])).digest("hex");
      kept.set(sys.id, { ...d, hash });
      await collection().updateOne({ _id: sys.id }, { $set: hash === old?.hash ? { readAt: at, triedAt: at, error: "" } : { ...saved, hash } }, { upsert: true });
    } catch (e) {
      log.error(`[fms] ${sys.name}:`, e.message);
      // the last good numbers stay; an old plan may be the reason, so it is made again next time
      kept.set(sys.id, { jobs: new Int32Array(0), work: new Int32Array(0), stages: [], doers: [], own: null, problem: "", readAt: 0, ...old, plan: null, error: why(e), triedAt: at });
    }
  }

  function refresh() {
    running ||= (async () => {
      await load();
      const list = (await getSystems()).filter((s) => s.id), ids = [...new Map(list.map((s) => [s.id, s])).values()];
      progress = { done: 0, total: ids.length };
      const queue = [...ids].sort((a, b) => (kept.get(a.id)?.readAt || 0) - (kept.get(b.id)?.readAt || 0));
      await Promise.all([0, 1, 2].map(async () => { for (let s; (s = queue.shift());) { await readOne(s); progress.done++; } }));
      finished = now();
    })().catch((e) => log.error("[fms] reading stopped:", e.message)).finally(() => { running = null; progress = null; });
    return running;
  }

  return {
    refresh, load,
    status: () => ({ reading: running && { done: 0, total: 0, ...progress }, readAt: finished ? new Date(finished).toISOString() : null }),
    // Starts reading in the background when the numbers are old. `press`: somebody pressed the button.
    wake(press) { const t = now(); if (!running && t - finished > (press ? AGAIN : FRESH) && t - asked > 60_000) { asked = t; refresh(); return true; } return !!running; },
    // Every rolled-out system with its data; the ones that give no numbers too.
    async list() {
      await load();
      const seen = new Set();
      return (await getSystems()).map((s, i) => {
        const twice = s.id && seen.has(s.id); // the same sheet under two names must not count double
        seen.add(s.id);
        return { jobs: new Int32Array(0), work: new Int32Array(0), stages: [], doers: [], own: null, problem: "", error: "", readAt: 0, ...(s.id && kept.get(s.id)), id: s.id || `no-sheet:${s.name}`, sheet: !!s.id, name: s.name, depts: s.depts || [s.department || "No department"], dept: (s.depts || [s.department || "No department"]).join(" + "), format: s.format, pc: s.pc, hod: s.hod, owner: s.owner, url: s.fileUrl, ranking: s.ranking, ...(twice && { id: `twice:${i}`, jobs: new Int32Array(0), work: new Int32Array(0), problem: "This sheet is in the list twice. It is counted once." }) };
      });
    },
  };
}
