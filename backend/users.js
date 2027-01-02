import { hashPassword, samePassword } from "./password.js";
import { SCOPES, isActive, isAdmin, isOwner, mayChangeAccess, mayChangeDetails, mayGiveRole, roleId } from "./access/rules.js";
import { refuse } from "./access/store.js";

// User management. Every route here needs the login token of an active Owner or Admin.

const tokenOf = (req) => /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1] || "";
const text = (v) => String(v ?? "").trim(); // never let an object reach a MongoDB filter

// Express middleware: the role is read from the database each time, never from what the browser says.
export const adminOnly = (store) => async (req, res, next) => {
  try {
    const token = tokenOf(req), user = token && await store.user(token);
    if (!user) return res.status(401).json({ ok: false, error: "Your login has ended. Please log in again." });
    if (!isAdmin(user)) return res.status(403).json({ ok: false, error: "Only an Admin can do this." });
    req.admin = user; req.token = token;
  } catch (e) {
    console.error("[users] login check:", e.message);
    return res.status(500).json({ ok: false, error: "The login could not be checked. Try again." });
  }
  next();
};

// The same for everybody with a login: puts the person in req.user.
export const loggedIn = (store, options) => async (req, res, next) => {
  try {
    const token = tokenOf(req), user = token && await store.user(token, options);
    if (!user) return res.status(401).json({ ok: false, error: "Your login has ended. Please log in again." });
    req.user = user; req.token = token;
  } catch (e) {
    console.error("[users] login check:", e.message);
    return res.status(500).json({ ok: false, error: "The login could not be checked. Try again." });
  }
  next();
};

// Strip Mongo internals and the password before sending a user to the frontend.
export function safeUser(u) {
  if (!u) return null;
  return {
    fullName: u.fullName || "",
    email: u.email || "",
    mobile: u.mobile || "",
    username: u.username || "",
    role: u.role || "Employee",
    status: u.status || "Active",
    dept: u.dept || "",
    employee: u.employee || "", // the name of this person in the scores
    scope: u.scope || "", // whose scores; empty = as the role says
    mustChange: u.mustChange === true,
    lastLogin: u.lastLogin || "",
    canWork: u.canWork === true, // may work in the Checklist and FMS sheets
  };
}

// The visitor's address. Cloudflare, in front of Render, writes the first header itself, so a visitor cannot invent it.
export const addressOf = (req) => String(req.headers["cf-connecting-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0] || req.socket?.remoteAddress || "").trim();

const weak = (p) => (typeof p !== "string" || p.length < 8 || p.length > 200 || !/[a-z]/i.test(p) || !/\d/.test(p) ? "The password needs at least 8 characters, with a letter and a number." : "");

// Wrong passwords: 5 for one name from one address, 30 from one address and 50 for one name, each in 15 minutes.
const WINDOW = 15 * 60_000, LIMITS = [5, 30, 50];
export function createGuard(now = Date.now) {
  const fails = new Map();
  const keys = (id, ip) => [`both ${ip} ${id}`, `ip ${ip}`, `name ${id}`];
  const recent = (k) => (fails.get(k) || []).filter((t) => now() - t < WINDOW);
  return {
    blocked: (id, ip) => keys(id, ip).some((k, i) => recent(k).length >= LIMITS[i]),
    fail(id, ip) {
      if (fails.size > 5000) for (const k of fails.keys()) if (!recent(k).length) fails.delete(k);
      for (const k of keys(id, ip)) fails.set(k, [...recent(k), now()]);
    },
    ok(id, ip) { // a right password does not count
      const [both, ...rest] = keys(id, ip);
      fails.delete(both);
      for (const k of rest) fails.set(k, recent(k).slice(0, -1));
    },
  };
}

export function registerLogin(app, getUsers, store, guard = createGuard(), record) {
  app.post("/loginUser", async (req, res) => {
    try {
      const id = text(req.body?.loginId).slice(0, 200), name = id.toLowerCase(), ip = addressOf(req);
      if (guard.blocked(name, ip)) return res.status(429).json({ ok: false, error: "Too many wrong passwords. Try again in 15 minutes, or ask the Admin for a new password." });
      guard.fail(name, ip); // counted before the check, so many tries at the same moment count too
      const user = id && await getUsers().findOne({ $or: [{ username: id }, { email: id }] });
      if (!await samePassword(req.body?.password, user?.password) || user.deleted === true) return res.json({ ok: false, error: "Wrong username or password." });
      guard.ok(name, ip);
      if (text(user.status).toLowerCase() === "blocked") return res.json({ ok: false, error: "Account is blocked." });
      await getUsers().updateOne({ username: user.username }, { $set: { lastLogin: new Date().toISOString() } });
      const token = await store.login(user.username).catch((e) => { console.error("[correction] login:", e.message); return ""; });
      res.json({ ok: true, user: safeUser(user), token });
    } catch (e) {
      console.error("[users] login:", e.message);
      res.json({ ok: false, error: "The login could not be checked. Try again." });
    }
  });
  // Everybody's own password. After a password from the Admin this is the only thing that works until it is done.
  app.post("/changePassword", loggedIn(store, { any: true }), async (req, res) => {
    try {
      const { current, next } = req.body || {}, name = req.user.username.toLowerCase(), ip = addressOf(req), no = (error, code = 200) => res.status(code).json({ ok: false, error });
      if (guard.blocked(name, ip)) return no("Too many wrong passwords. Try again in 15 minutes.", 429);
      guard.fail(name, ip);
      const user = await getUsers().findOne({ username: req.user.username });
      if (!await samePassword(current, user?.password)) return no("The current password is wrong.");
      guard.ok(name, ip);
      if (weak(next)) return no(weak(next));
      if (next === current) return no("Choose a password that is different from the current one.");
      await getUsers().updateOne({ username: user.username }, { $set: { password: await hashPassword(next), mustChange: false } });
      await store.logout(user.username, req.token);
      await record?.(user.username, "password changed", user.username, [{ field: "password", from: "", to: "changed" }]);
      res.json({ ok: true });
    } catch (e) {
      console.error("[users] password:", e.message);
      res.json({ ok: false, error: "The password could not be changed. Try again." });
    }
  });
  // Ends this login on the server too, not only in the browser.
  app.post("/logoutUser", async (req, res) => {
    try { const token = tokenOf(req); if (token) await store.end(token); res.json({ ok: true }); }
    catch (e) { console.error("[users] logout:", e.message); res.json({ ok: false, error: "The login could not be ended." }); }
  });
}

export default function registerUserRoutes(app, getUsers, store, access, isDoer = () => true) {
  const guard = adminOnly(store);
  const route = (path, run) => app.post(path, guard, async (req, res) => {
    try { res.json({ ok: true, ...(await run(req.body || {}, req)) }); }
    catch (e) { res.status(e.status || 200).json({ ok: false, error: e.message }); }
  });
  const change = (path, run) => route(path, (b, req) => access.oneByOne(() => run(b, req)));
  const all = async () => (await getUsers().find({}).toArray());
  async function target(b) {
    const u = await access.find(text(b.username));
    if (!u) throw new Error("User not found.");
    return u;
  }
  // Role, status and work: the rules for who may change them, and never without an active Owner.
  async function checkAccess(actor, u, next = {}) {
    if (!mayChangeAccess(actor, u)) throw refuse(actor.username === u.username ? "You cannot change your own role, status or access." : "Only the Owner can change an Admin or an Owner.");
    const after = { ...u, ...next };
    if (isOwner(u) && isActive(u) && !(isOwner(after) && isActive(after)) && !(await all()).some((x) => x.username !== u.username && isOwner(x) && isActive(x))) throw refuse("This is the last active Owner. Make somebody else Owner first.");
  }
  async function roleName(actor, name) {
    const r = await access.role(name);
    if (!r) throw new Error("This role does not exist.");
    if (!mayGiveRole(actor, r.name)) throw refuse("Only the Owner can make somebody an Admin or an Owner.");
    return r.name;
  }
  const statusOf = (v) => { const s = ["Active", "Blocked"].find((x) => x.toLowerCase() === text(v).toLowerCase()); if (!s) throw new Error("The status must be Active or Blocked."); return s; };
  // A user ID or email leads to one person only, because both can be used to log in.
  async function checkFree(ids, except) {
    const taken = new Map();
    for (const u of await all()) if (u.username !== except) for (const v of [u.username, u.email]) if (text(v)) taken.set(text(v).toLowerCase(), u);
    for (const [what, v] of ids) {
      const other = v && taken.get(v.toLowerCase());
      if (other) throw new Error(other.deleted ? `This ${what} belongs to a deleted user. Choose another one.` : what === "username" ? "Username already exists." : `This ${what} is already used by another user.`);
    }
  }

  route("/listUsers", async (b, req) => {
    const users = (await all()).filter((u) => u.deleted !== true), [count, roles] = await Promise.all([access.counts(users), access.roles()]);
    return {
      users: users.map((u) => ({ ...safeUser(u), createdDate: u.createdDate || "", systems: count.get(u.username), mayChange: mayChangeAccess(req.admin, u), mayEdit: mayChangeDetails(req.admin, u) })),
      roles: roles.map((r) => r.name).filter((n) => mayGiveRole(req.admin, n)),
    };
  });

  // Whose scores a person sees: own department, own employee name, and how far.
  async function checkScope(b, u) {
    const out = {};
    if (b.dept !== undefined && text(b.dept) !== text(u?.dept)) out.dept = text(b.dept).slice(0, 60);
    if (b.scope !== undefined && text(b.scope) !== text(u?.scope)) { out.scope = text(b.scope); if (out.scope && !SCOPES.includes(out.scope)) throw new Error("Choose whose scores this user sees."); }
    if (b.employee !== undefined && text(b.employee) !== text(u?.employee)) {
      out.employee = text(b.employee).slice(0, 120);
      if (out.employee && !isDoer(out.employee)) throw new Error("This employee is not on the dashboard.");
      const other = out.employee && (await all()).find((x) => x.deleted !== true && x.username !== u?.username && text(x.employee).toLowerCase() === out.employee.toLowerCase());
      if (other) throw new Error(`This employee is already linked to the user ${other.username}.`);
    }
    return out;
  }
  const checkEmail = (v) => { if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new Error("This email address is not complete."); };

  change("/createUser", async (b, req) => {
    const username = text(b.username), email = text(b.email);
    if (!/^[\w.@-]{2,60}$/.test(username)) throw new Error("The user ID needs 2 to 60 letters, numbers, dots, - or _, without spaces.");
    if (weak(b.password)) throw new Error(weak(b.password));
    checkEmail(email);
    const role = await roleName(req.admin, text(b.role) || "Employee"), status = statusOf(text(b.status) || "Active"), scope = await checkScope(b);
    await checkFree([["username", username], ["email", email]]);
    await getUsers().insertOne({
      fullName: text(b.fullName), email, mobile: text(b.mobile), username, password: await hashPassword(b.password), role, status, scope: "", ...scope,
      mustChange: true, createdDate: new Date().toISOString(), lastLogin: "",
    });
    await access.record(req.admin.username, "user created", username, [{ field: "role", from: "", to: role }, { field: "status", from: "", to: status }, ...Object.entries(scope).filter(([, v]) => v).map(([field, to]) => ({ field, from: "", to }))]);
  });

  const update = async (b, req) => {
    const u = await target(b), set = {}, notes = [];
    if (!mayChangeDetails(req.admin, u)) throw refuse("Only the Owner can change an Admin or an Owner.");
    for (const k of ["fullName", "email", "mobile"]) if (b[k] !== undefined && text(b[k]) !== text(u[k])) set[k] = text(b[k]);
    const rights = {};
    if (b.role !== undefined && roleId(b.role) !== roleId(u.role || "Employee")) rights.role = text(b.role);
    if (b.status !== undefined && text(b.status).toLowerCase() !== text(u.status || "Active").toLowerCase()) rights.status = statusOf(b.status);
    if (b.canWork !== undefined && (b.canWork === true) !== (u.canWork === true)) rights.canWork = b.canWork === true;
    Object.assign(rights, await checkScope(b, u));
    if (Object.keys(rights).length) { await checkAccess(req.admin, u, rights); if (rights.role) rights.role = await roleName(req.admin, rights.role); }
    if (set.email) { checkEmail(set.email); await checkFree([["email", set.email]], u.username); }
    Object.assign(set, rights);
    for (const [k, v] of Object.entries(set)) notes.push({ field: k, from: u[k] ?? "", to: v });
    if (b.password) { // only overwrite if provided; a password from somebody else has to be changed at the next login
      if (weak(b.password)) throw new Error(weak(b.password));
      set.password = await hashPassword(b.password); set.mustChange = u.username !== req.admin.username;
      notes.push({ field: "password", from: "", to: "changed" });
    }
    if (!notes.length) return;
    await getUsers().updateOne({ username: u.username }, { $set: set });
    if (set.password || rights.status === "Blocked") await store.logout(u.username, req.token); // whoever knew the old password is logged out
    await access.record(req.admin.username, set.password && notes.length === 1 ? "password reset" : rights.status === "Blocked" && notes.length === 1 ? "user blocked" : "user changed", u.username, notes);
  };
  change("/updateUser", update);
  change("/setUserStatus", (b, req) => update({ username: b.username, status: b.status }, req));

  // what: "role" (role), "give" or "remove" (systems), "block", "unblock". Who may not be changed is skipped, and named.
  route("/bulkUsers", async (b, req) => {
    const names = [...new Set((Array.isArray(b.usernames) ? b.usernames : []).map(text).filter(Boolean))].slice(0, 500), ids = (Array.isArray(b.systems) ? b.systems : []).map(text).filter(Boolean), done = [], skipped = [];
    if (!names.length) throw new Error("Choose at least one user.");
    const give = async (username) => {
      const u = await getUsers().findOne({ username });
      if (u && isAdmin(u)) { await checkAccess(req.admin, u); throw new Error("This role already has every system."); }
      const now = new Map((await access.of(username)).map((s) => [s.id, s.own]));
      await access.save(req.admin, username, ids.map((system) => ({ system, on: b.what === "give", allow: now.get(system)?.allow, block: now.get(system)?.block, until: now.get(system)?.until })));
    };
    const work = { role: (username) => access.oneByOne(() => update({ username, role: text(b.role) }, req)), block: (username) => access.oneByOne(() => update({ username, status: "Blocked" }, req)), unblock: (username) => access.oneByOne(() => update({ username, status: "Active" }, req)), give, remove: give };
    if (!Object.hasOwn(work, String(b.what))) throw new Error("Choose what to change.");
    if (b.what === "role" && !text(b.role)) throw new Error("Choose a role.");
    if (/give|remove/.test(b.what) && !ids.length) throw new Error("Choose at least one system.");
    for (const username of names) { try { await work[b.what](username); done.push(username); } catch (e) { skipped.push({ username, reason: e.message }); } }
    return { done, skipped };
  });

  change("/deleteUser", async (b, req) => {
    const u = await target(b);
    await checkAccess(req.admin, u, { deleted: true });
    if (text(b.confirm) !== u.username) throw new Error("Type the user ID to delete this user.");
    await getUsers().updateOne({ username: u.username }, { $set: { deleted: true, status: "Deleted", deletedAt: new Date().toISOString(), deletedBy: req.admin.username } });
    await store.logout(u.username);
    await access.record(req.admin.username, "user deleted", u.username, [{ field: "status", from: u.status || "Active", to: "Deleted" }]);
  });
}
