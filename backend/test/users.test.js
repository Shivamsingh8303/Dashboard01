import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import registerUserRoutes, { addressOf, adminOnly, createGuard, registerLogin } from "../users.js";
import registerEmployeeEmailRoutes from "../employeeEmails.js";
import { hashOldPasswords, hashPassword, isHashed, samePassword } from "../password.js";
import { createCorrectionStore } from "../correction/store.js";

// Just enough of MongoDB for the users and the logins.
function fakeDb(seed) {
  const cols = {};
  const ok = (doc, q) => Object.entries(q).every(([k, v]) => (k === "$or" ? v.some((x) => ok(doc, x)) : v?.$ne !== undefined ? doc[k] !== v.$ne : v?.$gt !== undefined ? doc[k] > v.$gt : doc[k] === v));
  const collection = (name) => {
    const list = (cols[name] ||= []);
    return {
      list, createIndex: async () => {}, find: () => ({ toArray: async () => list }), findOne: async (q) => list.find((d) => ok(d, q)) || null,
      insertOne: async (d) => { list.push(d); },
      updateOne: async (q, { $set }) => { const d = list.find((x) => ok(x, q)); if (d) Object.assign(d, $set); return { matchedCount: d ? 1 : 0 }; },
      deleteOne: async (q) => { const i = list.findIndex((d) => ok(d, q)); if (i >= 0) list.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
      deleteMany: async (q) => { for (let i = list.length; i--;) if (ok(list[i], q)) list.splice(i, 1); },
    };
  };
  collection("users").list.push(...seed);
  return { collection };
}

async function setup(t, guard) {
  const db = fakeDb([
    { username: "boss", password: "secret-1", role: "Admin", status: "Active", fullName: "Boss" },
    { username: "asha", password: "secret-2", role: "Employee", status: "Active", fullName: "Asha" },
  ]);
  const store = createCorrectionStore(() => db, "users", () => ""), app = express();
  app.use(express.json());
  registerUserRoutes(app, () => db.collection("users"), store);
  registerLogin(app, () => db.collection("users"), store, guard);
  registerEmployeeEmailRoutes(app, () => { throw new Error("reached the database"); }, adminOnly(store));
  app.post("/syncSheet", adminOnly(store), (req, res) => res.json({ ok: true, by: req.admin.username }));
  const server = app.listen(0); t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const call = async (path, token, body = {}) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
    return [r.status, await r.json()];
  };
  return { db, store, call, users: db.collection("users").list };
}
const ROUTES = ["/listUsers", "/createUser", "/updateUser", "/setUserStatus", "/deleteUser", "/syncSheet", "/getEmployeeEmails", "/saveEmployeeEmails"];

test("without an Admin login nothing can be seen or changed", async (t) => {
  const { store, call, users } = await setup(t), before = JSON.stringify(users), employee = await store.login("asha");
  const body = { username: "boss", password: "x", role: "Admin", status: "Blocked" };
  for (const path of ROUTES) for (const [token, code] of [["", 401], ["f".repeat(64), 401], ["nonsense", 401], [employee, 403]]) {
    const [status, r] = await call(path, token, body);
    assert.equal(status, code, path); assert.equal(r.ok, false); assert.equal(r.users, undefined);
  }
  assert.equal(JSON.stringify(users), before);
});

test("an Admin can do everything, and no password is sent out", async (t) => {
  const { store, call, users } = await setup(t), admin = await store.login("boss");
  const [, list] = await call("/listUsers", admin);
  assert.deepEqual(list.users.map((u) => u.username), ["boss", "asha"]); assert.doesNotMatch(JSON.stringify(list), /secret|password/);
  assert.equal((await call("/createUser", admin, { username: "ravi", password: "p-123", fullName: "Ravi" }))[1].ok, true);
  assert.equal((await call("/createUser", admin, { username: "ravi", password: "p-123" }))[1].error, "Username already exists.");
  assert.match((await call("/createUser", admin, { username: "nopw" }))[1].error, /Password is required/);
  await call("/updateUser", admin, { username: "ravi", fullName: "Ravi K" });
  assert.equal(users[2].fullName, "Ravi K"); assert.ok(isHashed(users[2].password)); assert.ok(await samePassword("p-123", users[2].password)); assert.equal(users[2].role, "Employee");
  await call("/setUserStatus", admin, { username: "ravi", status: "Blocked" }); assert.equal(users[2].status, "Blocked");
  assert.equal((await call("/deleteUser", admin, { username: "ravi" }))[1].ok, true); assert.equal(users.length, 2);
  assert.equal((await call("/syncSheet", admin, { username: "asha" }))[1].by, "boss");
});

test("a login stops working when it is old, or the person is blocked, demoted or deleted", async (t) => {
  const { db, store, call, users } = await setup(t), admin = await store.login("boss"), code = async () => (await call("/listUsers", admin))[0];
  assert.equal(await code(), 200);
  users[0].status = "Blocked"; assert.equal(await code(), 401);
  users[0].status = "Active"; users[0].role = "Employee"; assert.equal(await code(), 403);
  users[0].role = "Admin"; assert.equal(await code(), 200);
  db.collection("correctionSessions").list[0].at = new Date(Date.now() - 13 * 3600_000); assert.equal(await code(), 401);
});

test("a new password ends the other logins of that person, not the one that changed it", async (t) => {
  const { store, call } = await setup(t), mine = await store.login("boss"), other = await store.login("boss"), asha = await store.login("asha");
  await call("/updateUser", mine, { username: "boss", password: "new-secret" });
  assert.equal((await call("/listUsers", mine))[0], 200); assert.equal((await call("/listUsers", other))[0], 401);
  assert.equal((await store.user(asha)).username, "asha");
  await call("/deleteUser", mine, { username: "asha" }); assert.equal(await store.user(asha), null);
});

test("an object in place of a username matches nobody", async (t) => {
  const { store, call, users } = await setup(t), admin = await store.login("boss");
  assert.equal((await call("/deleteUser", admin, { username: { $ne: null } }))[1].ok, false); assert.equal(users.length, 2);
});

test("old passwords are hashed once and keep working", async (t) => {
  const { db, call, users } = await setup(t), login = async (loginId, password) => (await call("/loginUser", "", { loginId, password }))[1];
  users.push({ username: "num", password: 12345, status: "Active" }, { username: "none", status: "Active" }, { username: "done", password: await hashPassword("kept"), status: "Active" });
  const done = users[4].password;
  users.forEach((u, i) => { u._id = i; });
  assert.equal(await hashOldPasswords(db.collection("users")), 3); assert.equal(await hashOldPasswords(db.collection("users")), 0);
  assert.ok(users.every((u) => u.username === "none" || isHashed(u.password))); assert.equal(users[4].password, done); assert.ok(!("password" in users[3]));
  for (const [id, pw] of [["boss", "secret-1"], ["asha", "secret-2"], ["num", "12345"], ["done", "kept"]]) assert.equal((await login(id, pw)).ok, true, id);
  for (const pw of ["", undefined, null, "undefined", { $ne: null }, users[0].password]) { assert.equal((await login("none", pw)).ok, false); assert.equal((await login("boss", pw)).ok, false); }
});

test("login: the answer does not tell whether the name exists, and carries no password", async (t) => {
  const { db, call, users } = await setup(t); users[1].email = "a@b.in"; users.forEach((u, i) => { u._id = i; }); await hashOldPasswords(db.collection("users"));
  const login = async (loginId, password) => (await call("/loginUser", "", { loginId, password }))[1];
  assert.deepEqual(await login("boss", "no"), await login("nobody", "no"));
  const r = await login(" a@b.in ", "secret-2"); assert.equal(r.user.username, "asha"); assert.match(r.token, /^[a-f0-9]{64}$/); assert.doesNotMatch(JSON.stringify(r), /scrypt|secret/);
  users[1].status = "Blocked"; assert.equal((await login("asha", "secret-2")).error, "Account is blocked."); assert.equal((await login("asha", "no")).error, "Wrong username or password.");
  assert.equal((await login({ $ne: null }, "secret-1")).ok, false);
});

test("five wrong passwords stop the login for 15 minutes, other people can go on", async (t) => {
  let now = 0; const { db, call, users } = await setup(t, createGuard(() => now)); users.forEach((u, i) => { u._id = i; }); await hashOldPasswords(db.collection("users"));
  const login = (loginId, password) => call("/loginUser", "", { loginId, password });
  for (let i = 0; i < 40; i++) assert.equal((await login("boss", "secret-1"))[0], 200); // right ones never count
  const many = await Promise.all(Array.from({ length: 9 }, () => login("boss", "no")));
  assert.equal(many.filter(([code]) => code === 200).length, 5);
  assert.equal((await login("BOSS", "secret-1"))[0], 429); assert.equal((await login("asha", "secret-2"))[1].ok, true);
  now += 15 * 60_000; assert.equal((await login("boss", "secret-1"))[1].ok, true);
});

test("wrong passwords are also counted for one address and for one name", () => {
  const a = createGuard(() => 0); for (let i = 0; i < 30; i++) a.fail("u" + i, "1"); assert.ok(a.blocked("new", "1")); assert.ok(!a.blocked("new", "2"));
  const b = createGuard(() => 0); for (let i = 0; i < 50; i++) b.fail("boss", "ip" + i); assert.ok(b.blocked("boss", "new")); assert.ok(!b.blocked("asha", "new"));
  const req = (headers) => addressOf({ headers, socket: { remoteAddress: "9" } });
  assert.deepEqual([req({ "cf-connecting-ip": "1", "x-forwarded-for": "2, 3" }), req({ "x-forwarded-for": "2, 3" }), req({})], ["1", "2", "9"]);
});
