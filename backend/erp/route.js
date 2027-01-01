// ERP page: production and lot inward, from the daily totals that the office PC sends (see sync.js). Admin only.
export const FINISH = "FOLDING FINISH"; // the last process of the cloth
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const round = (o) => { for (const k in o) if (typeof o[k] === "number") o[k] = Math.round(o[k] * 100) / 100; return o; };

// One cloth goes through many processes, so their meters are never added up: each process has its own line.
export function summary(docs, master = "") {
  const mine = (x) => !master || x.master === master, line = (map, key, start) => map.get(key) || map.set(key, { ...start }).get(key);
  const processes = new Map(), masters = new Map(), names = new Set(), days = [];
  for (const d of docs) {
    const day = { day: d._id, inMeter: 0, inTaka: 0, inLots: 0, finMeter: 0, finTaka: 0 };
    for (const x of [...d.production, ...d.inward]) names.add(x.master);
    for (const x of d.inward.filter(mine)) {
      const m = line(masters, x.master, { master: x.master, inMeter: 0, inTaka: 0, inLots: 0, finMeter: 0, finTaka: 0 });
      for (const o of [day, m]) { o.inMeter += x.meter; o.inTaka += x.taka; o.inLots += x.lots; }
    }
    for (const x of d.production.filter(mine)) {
      const p = line(processes, x.process, { process: x.process, seq: x.seq, fresh: 0, repeat: 0, taka: 0, entries: 0 });
      p.fresh += x.fresh; p.repeat += x.repeat; p.taka += x.taka; p.entries += x.entries;
      if (x.process !== FINISH) continue;
      const m = line(masters, x.master, { master: x.master, inMeter: 0, inTaka: 0, inLots: 0, finMeter: 0, finTaka: 0 });
      for (const o of [day, m]) { o.finMeter += x.fresh + x.repeat; o.finTaka += x.taka; }
    }
    days.push(round(day));
  }
  const total = { inMeter: 0, inTaka: 0, inLots: 0, finMeter: 0, finTaka: 0 };
  for (const d of days) for (const k in total) total[k] += d[k];
  return { total: round(total), days: days.reverse(), processes: [...processes.values()].map(round).sort((a, b) => a.seq - b.seq || a.process.localeCompare(b.process)), masters: [...masters.values()].map(round).sort((a, b) => b.finMeter - a.finMeter), names: [...names].sort() };
}

export default function registerErpRoutes(app, { adminOnly, getDb }) {
  app.post("/erp", adminOnly, async (req, res) => {
    try {
      const { from, to, master } = req.body || {}, col = getDb().collection("erpDaily");
      const [meta, first, last] = await Promise.all([getDb().collection("erpMeta").findOne({ _id: "sync" }), ...[1, -1].map((s) => col.find({}, { projection: { _id: 1 } }).sort({ _id: s }).limit(1).next())]);
      if (!last) return res.json({ ok: true, empty: true });
      const a = isDay(from) ? from : new Date(Date.parse(last._id) - 6 * 86400000).toISOString().slice(0, 10), b = isDay(to) ? to : last._id;
      if (a > b) return res.json({ ok: false, error: "The From date is after the To date." });
      const docs = await col.find({ _id: { $gte: a, $lte: b } }).sort({ _id: 1 }).toArray();
      res.json({ ok: true, at: meta?.at || null, first: first._id, last: last._id, from: a, to: b, ...summary(docs, typeof master === "string" ? master : "") });
    } catch (e) { console.error("[erp]", e.message); res.status(500).json({ ok: false, error: "The ERP numbers could not be read. Try again." }); }
  });
}
