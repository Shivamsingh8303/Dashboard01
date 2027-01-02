// The Admin Panel's access API. /access/me is for everybody with a login, the rest only for Owner and Admin.
import { adminOnly } from "../users.js";
import { isAdmin } from "./rules.js";

export default function registerAccessRoutes(app, { store, access, getSystems }) {
  const answer = (run) => async (req, res) => {
    res.set("Cache-Control", "no-store");
    try { res.json({ ok: true, ...(await run(req.body || {}, req)) }); }
    catch (e) { if (!e.status) console.error("[access]", e.message); res.status(e.status || 500).json({ ok: false, error: e.status ? e.message : "Something went wrong. Try again." }); }
  };
  const admin = (path, run) => app.post(path, adminOnly(store), answer(run));

  app.post("/access/me", async (req, res, next) => {
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1];
    req.user = token && await store.user(token).catch(() => null);
    if (!req.user) return res.status(401).json({ ok: false, error: "Your login has ended. Please log in again." });
    next();
  }, answer(async (b, { user }) => ({ role: user.role, adminPanel: isAdmin(user), systems: await access.list(user) })));

  admin("/access/roles", async () => ({ roles: await access.roles() }));
  admin("/access/systems", async () => { // a new system of the sheet appears here by itself, OFF for everybody
    await getSystems().then(access.addSystems).catch((e) => console.error("[access] systems:", e.message));
    return { systems: await access.systems() };
  });
  admin("/access/user", async (b) => ({ systems: await access.of(b.username) }));
  admin("/access/save", (b, req) => access.save(req.admin, b.username, b.changes));
  admin("/access/activity", async (b) => ({ entries: await access.activity(b.limit) }));
}
