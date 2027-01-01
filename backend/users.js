import { hashPassword, samePassword } from "./password.js";

// User management. Every route here needs the login token of an active Admin.

const tokenOf = (req) => /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1] || "";
const text = (v) => String(v ?? "").trim(); // never let an object reach a MongoDB filter

// Express middleware: the role is read from the database each time, never from what the browser says.
export const adminOnly = (store) => async (req, res, next) => {
  try {
    const token = tokenOf(req), user = token && await store.user(token);
    if (!user) return res.status(401).json({ ok: false, error: "Your login has ended. Please log in again." });
    if (text(user.role).toLowerCase() !== "admin") return res.status(403).json({ ok: false, error: "Only an Admin can do this." });
    req.admin = user; req.token = token;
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
    canWork: u.canWork === true, // may work in the Checklist and FMS sheets
  };
}

// The visitor's address. Cloudflare, in front of Render, writes the first header itself, so a visitor cannot invent it.
export const addressOf = (req) => String(req.headers["cf-connecting-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0] || req.socket?.remoteAddress || "").trim();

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

export function registerLogin(app, getUsers, store, guard = createGuard()) {
  app.post("/loginUser", async (req, res) => {
    try {
      const id = text(req.body?.loginId).slice(0, 200), name = id.toLowerCase(), ip = addressOf(req);
      if (guard.blocked(name, ip)) return res.status(429).json({ ok: false, error: "Too many wrong passwords. Try again in 15 minutes, or ask the Admin for a new password." });
      guard.fail(name, ip); // counted before the check, so many tries at the same moment count too
      const user = id && await getUsers().findOne({ $or: [{ username: id }, { email: id }] });
      if (!await samePassword(req.body?.password, user?.password)) return res.json({ ok: false, error: "Wrong username or password." });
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
}

export default function registerUserRoutes(app, getUsers, store) {
  const guard = adminOnly(store);
  const route = (path, run) => app.post(path, guard, async (req, res) => {
    try { res.json({ ok: true, ...(await run(req.body || {}, req)) }); }
    catch (e) { res.json({ ok: false, error: e.message }); }
  });
  const found = (n) => { if (!n) throw new Error("User not found."); };

  route("/listUsers", async () => ({ users: (await getUsers().find({}).toArray()).map(safeUser) }));

  route("/createUser", async (b) => {
    const username = text(b.username);
    if (!username) throw new Error("Username is required.");
    if (!text(b.password)) throw new Error("Password is required for a new user.");
    if (await getUsers().findOne({ username })) throw new Error("Username already exists.");
    await getUsers().insertOne({
      fullName: text(b.fullName), email: text(b.email), mobile: text(b.mobile), username,
      password: await hashPassword(b.password), role: text(b.role) || "Employee", status: text(b.status) || "Active", canWork: b.canWork === true,
      createdDate: new Date().toISOString(), lastLogin: "",
    });
  });

  route("/updateUser", async (b, req) => {
    const username = text(b.username), set = {};
    for (const k of ["fullName", "email", "mobile", "role", "status"]) if (b[k] !== undefined) set[k] = text(b[k]);
    if (b.canWork !== undefined) set.canWork = b.canWork === true;
    if (b.password) set.password = await hashPassword(b.password); // only overwrite if provided
    found((await getUsers().updateOne({ username }, { $set: set })).matchedCount);
    if (set.password) await store.logout(username, req.token); // whoever knew the old password is logged out
  });

  route("/setUserStatus", async (b) => {
    found((await getUsers().updateOne({ username: text(b.username) }, { $set: { status: text(b.status) } })).matchedCount);
  });

  route("/deleteUser", async (b) => {
    const username = text(b.username);
    found((await getUsers().deleteOne({ username })).deletedCount);
    await store.logout(username);
  });
}
