// The doers and who of them is Active. The list comes from the Google Sheet with every sync ("employeeList").
// What an Admin sets in the application is kept apart in "employeeStatus" and goes on top of it, so it survives
// every sync. The sheet itself is never changed.

const COLLECTION = "employeeStatus", STATUSES = ["Active", "Inactive"];
const NAME = "Person Name", SHEET_STATUS = "ACTIVE / NOT ACTIVE", OFF = /not|inactive/i;
const clean = (v) => (typeof v === "string" ? v.trim() : "");
export const keyOf = (name) => String(name ?? "").trim().toUpperCase();
export const COUNTED = { [SHEET_STATUS]: { $not: OFF } }; // Active, #N/A and blank
export const sheetStatus = (v) => { const s = String(v ?? "").trim(); return OFF.test(s) ? "Inactive" : /^active$/i.test(s) ? "Active" : s || "Blank"; };

export function createEmployeeStatus(getDb) {
  const all = () => getDb().collection(COLLECTION).find({}).toArray();
  return {
    all,
    version: async () => (await all()).map((x) => `${x.key}=${x.status}`).sort().join("|"),
    // MongoDB filter for the rows that count: the status of the sheet, unless an Admin set another one.
    async match(scores) {
      const set = new Map((await all()).map((x) => [x.key, x.status]));
      if (!set.size) return COUNTED;
      const names = (await scores.distinct(NAME)).filter((n) => set.has(keyOf(n))), of = (s) => names.filter((n) => set.get(keyOf(n)) === s);
      return { $and: [{ $or: [COUNTED, { [NAME]: { $in: of("Active") } }] }, { [NAME]: { $nin: of("Inactive") } }] };
    },
    async *apply(rows) { // writes the Admin's status on the rows
      const set = new Map((await all()).map((x) => [x.key, x.status]));
      for await (const r of rows) { const status = set.get(keyOf(r.name)); yield status ? { ...r, active: status } : r; }
    },
    async doers() {
      const [saved, set] = await Promise.all([getDb().collection("employeeList").findOne({ _id: "list" }), all()]), of = new Map(set.map((x) => [x.key, x]));
      return (saved?.people || []).map((p) => { const s = of.get(keyOf(p.name)); return { ...p, status: s?.status || p.sheet, ...(s && { by: s.by, at: s.at }) }; });
    },
  };
}

export default function registerEmployeeStatusRoutes(app, { getDb, status, adminOnly, refresh }) {
  const fail = (res, e) => { console.error("[employee status]", e.message); res.status(500).json({ ok: false, error: "The status could not be read or saved. Try again." }); };

  // Every doer of the sheet, the Inactive ones too: [{ name, dept, link, days, sheet, status, by?, at? }]
  app.post("/doers", adminOnly, async (req, res) => {
    try { res.json({ ok: true, list: await status.doers() }); } catch (e) { fail(res, e); }
  });

  app.post("/setEmployeeStatus", adminOnly, async (req, res) => {
    try {
      const key = keyOf(clean(req.body?.name)), to = clean(req.body?.status), col = getDb().collection(COLLECTION);
      if (!STATUSES.includes(to)) return res.json({ ok: false, error: "The status must be Active or Inactive." });
      const doer = key && (await status.doers()).find((x) => keyOf(x.name) === key);
      if (!doer) return res.json({ ok: false, error: "This doer was not found." });
      if (doer.sheet === to) await col.deleteOne({ key }); // the same as in the sheet: nothing of our own is needed
      else await col.updateOne({ key }, { $set: { key, name: doer.name, status: to, by: req.admin.username, at: new Date().toISOString() } }, { upsert: true });
      console.log(`[employee status] ${req.admin.username}: ${doer.name} -> ${to}`);
      await refresh(); // the next /getData already has it
      res.json({ ok: true, name: doer.name, status: to });
    } catch (e) { fail(res, e); }
  });
}
