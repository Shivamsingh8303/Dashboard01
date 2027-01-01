// Active / Inactive set by an Admin in the application. It is kept in MongoDB ("employeeStatus") and goes on top of
// the status from the Google Sheet, so it survives every sync. The sheet itself is never changed.
// People who are Inactive in the sheet are not synced at all: they can only be made Active there.

const COLLECTION = "employeeStatus", STATUSES = ["Active", "Inactive"];
const clean = (v) => (typeof v === "string" ? v.trim() : "");
const keyOf = (name) => String(name ?? "").trim().toUpperCase();

export function createEmployeeStatus(getDb) {
  const all = () => getDb().collection(COLLECTION).find({}).toArray();
  return {
    all,
    isInactive: async (name) => (await getDb().collection(COLLECTION).findOne({ key: keyOf(name) }))?.status === "Inactive",
    version: async () => (await all()).map((x) => `${x.key}=${x.status}`).sort().join("|"),
    // The rows of the sheet with the Admin's status on them, without the people who are Inactive.
    async *apply(rows) {
      const set = new Map((await all()).map((x) => [x.key, x.status]));
      for await (const r of rows) {
        const status = set.get(keyOf(r.name));
        if (status !== "Inactive") yield status ? { ...r, active: status } : r;
      }
    },
  };
}

export default function registerEmployeeStatusRoutes(app, { getDb, status, adminOnly, findEmployee, refresh }) {
  const fail = (res, e) => { console.error("[employee status]", e.message); res.status(500).json({ ok: false, error: "The status could not be read or saved. Try again." }); };

  app.post("/inactiveEmployees", adminOnly, async (req, res) => {
    try {
      const list = (await status.all()).filter((x) => x.status === "Inactive").map(({ name, dept, by, at }) => ({ name, dept, by, at }));
      res.json({ ok: true, list: list.sort((a, b) => a.name.localeCompare(b.name)) });
    } catch (e) { fail(res, e); }
  });

  app.post("/setEmployeeStatus", adminOnly, async (req, res) => {
    try {
      const name = clean(req.body?.name), to = clean(req.body?.status), key = keyOf(name), col = getDb().collection(COLLECTION);
      if (!STATUSES.includes(to)) return res.json({ ok: false, error: "The status must be Active or Inactive." });
      const known = name && (findEmployee(name) || await col.findOne({ key })); // an Inactive person is no longer in the rows
      if (!known) return res.json({ ok: false, error: "This employee was not found." });
      await col.updateOne({ key }, { $set: { key, name: known.name, dept: known.dept || "", status: to, by: req.admin.username, at: new Date().toISOString() } }, { upsert: true });
      await refresh(); // the next /getData already has it
      res.json({ ok: true, name: known.name, status: to });
    } catch (e) { fail(res, e); }
  });
}
