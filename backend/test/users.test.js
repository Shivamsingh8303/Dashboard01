import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import registerUserRoutes, { adminOnly } from "../users.js";
import { createCorrectionStore } from "../correction/store.js";

// Just enough of MongoDB for the users and the logins.
function fakeDb(seed) {
  const cols = {};
  const ok = (doc, q) => Object.entries(q).every(([k, v]) => (v?.$ne !== undefined ? doc[k] !== v.$ne : v?.$gt !== undefined ? doc[k] > v.$gt : doc[k] === v));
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

async function setup(t) {
  const db = fakeDb([
    { username: "boss", password: "secret-1", role: "Admin", status: "Active", fullName: "Boss" },
    { username: "asha", password: "secret-2", role: "Employee", status: "Active", fullName: "Asha" },
  ]);
  const store = createCorrectionStore(() => db, "users", () => ""), app = express();
  app.use(express.json());
  registerUserRoutes(app, () => db.collection("users"), store);
  app.post("/syncSheet", adminOnly(store), (req, res) => res.json({ ok: true, by: req.admin.username }));
  const server = app.listen(0); t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const call = async (path, token, body = {}) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
    return [r.status, await r.json()];
  };
  return { db, store, call, users: db.collection("users").list };
}
const ROUTES = ["/listUsers", "/createUser", "/updateUser", "/setUserStatus", "/deleteUser", "/syncSheet"];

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
  assert.equal(users[2].fullName, "Ravi K"); assert.equal(users[2].password, "p-123"); assert.equal(users[2].role, "Employee");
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
