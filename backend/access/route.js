// The Admin Panel's access API. /access/me is for everybody with a login, the rest only for Owner and Admin.
import { adminOnly, loggedIn, safeUser } from "../users.js";
import { isAdmin, roleId } from "./rules.js";
import { refuse } from "./store.js";

export default function registerAccessRoutes(app, { store, access, getSystems, getUsers }) {
  const answer = (run) => async (req, res) => {
    res.set("Cache-Control", "no-store");
    try { res.json({ ok: true, ...(await run(req.body || {}, req)) }); }
    catch (e) { if (!e.status) console.error("[access]", e.message); res.status(e.status || 500).json({ ok: false, error: e.status ? e.message : "Something went wrong. Try again." }); }
  };
  const admin = (path, run) => app.post(path, adminOnly(store), answer(run));

  app.post("/access/me", loggedIn(store, { any: true }), answer(async (b, { user }) => {
    const [me, systems, see] = await Promise.all([access.find(user.username), access.list(user), access.see(user)]);
    return { user: safeUser(me), adminPanel: isAdmin(user), systems, see };
  }));

  admin("/access/roles", async () => {
    const [roles, all] = await Promise.all([access.roles(), getUsers().find({}).toArray()]), users = all.filter((u) => u.deleted !== true);
    return { roles: roles.map((r) => ({ ...r, id: r._id, users: users.filter((u) => roleId(u.role) === r._id).length })) };
  });
  admin("/access/systems", async () => { // a new system of the sheet appears here by itself, OFF for everybody
    await getSystems().then(access.addSystems).catch((e) => console.error("[access] systems:", e.message));
    return { systems: await access.systems() };
  });
  admin("/access/user", async (b) => ({ systems: await access.of(b.username) }));
  admin("/access/save", (b, req) => access.save(req.admin, b.username, b.changes));
  admin("/access/activity", (b) => access.activity(b));
  admin("/access/overview", () => access.overview());
  admin("/access/saveRole", (b, req) => access.saveRole(req.admin, b));
  admin("/access/saveRoleAccess", (b, req) => access.saveRoleAccess(req.admin, b));
  admin("/access/deleteRole", (b, req) => access.deleteRole(req.admin, b.id));
  admin("/access/saveSystem", (b, req) => access.saveSystem(req.admin, b));
  admin("/access/preview", async (b) => { // what this person sees, without logging in as them
    const user = await access.find(b.username);
    if (!user) throw refuse("User not found.", 404);
    const [systems, see] = await Promise.all([access.list(user), access.see(user)]);
    return { user: safeUser(user), adminPanel: isAdmin(user), systems, see };
  });
}
