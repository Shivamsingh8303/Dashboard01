import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { BUILTIN, PERMISSIONS, mayChangeAccess, mayGiveRole, maySee, permissionsOf, scopeOf } from "../access/rules.js";
import { createAccess } from "../access/store.js";
import registerAccessRoutes from "../access/route.js";
import { migrate } from "../access/migrate.js";
import { fakeDb } from "./access.fake.js";
import registerUserRoutes, { adminOnly, loggedIn, registerLogin } from "../users.js";
import { createCorrectionStore } from "../correction/store.js";
import registerWorkRoutes from "../work/route.js";
import registerDepartmentSystemRoutes from "../departmentSystems.js";
import { createStore } from "../assistant/data.js";
import { hashPassword, isHashed } from "../password.js";

const A = "a".repeat(30), B = "b".repeat(30), C = "c".repeat(30);
const PASSWORD = "secret-1", HASH = await hashPassword(PASSWORD);
const person = (username, role, more) => ({ username, role, status: "Active", fullName: username, email: `${username}@x.in`, password: HASH, ...more });

async function setup(t, more = []) {
  const db = fakeDb({ users: [person("owner", "Owner"), person("admin1", "Admin"), person("admin2", "Admin"), person("deo", "Data Entry Operator"), person("emp", "Employee"), ...more] });
  const clock = { now: Date.parse("2027-01-02T06:00:00Z") }, store = createCorrectionStore(() => db, "users", () => ""), access = createAccess(() => db, "users", () => clock.now), app = express();
  const sheet = [{ id: A, name: "Alpha FMS", depts: ["QC"], fileUrl: `https://docs.google.com/spreadsheets/d/${A}/edit` }, { id: B, name: "Beta Checklist", depts: ["HR"] }, { id: C, name: "Gamma", depts: ["HR"] }];
  await access.prepare(); await access.addSystems(sheet);
  app.use(express.json());
  registerUserRoutes(app, () => db.collection("users"), store, access); registerLogin(app, () => db.collection("users"), store, undefined, (...a) => access.record(...a)); registerDepartmentSystemRoutes(app, { guard: loggedIn(store), catalog: () => access.catalog(sheet), numbers: access.numbers }); registerAccessRoutes(app, { store, access, getSystems: async () => sheet, getUsers: () => db.collection("users") });
  // The sheet itself is not asked here: an allowed call gets past the 403.
  registerWorkRoutes(app, { store, access, getSystems: async () => sheet, log: async () => {}, account: "robot", getApi: () => ({ spreadsheets: { get: async () => { throw new Error("no sheet"); }, values: {} } }) });
  app.post("/adminThing", adminOnly(store), (q, r) => r.json({ ok: true }));
  const server = app.listen(0); t.after(() => server.close()); await new Promise((r) => server.once("listening", r));
  const call = async (path, token, body = {}) => { const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  const key = {}; for (const u of db.collection("users").list) key[u.username] = await store.login(u.username);
  const user = (name) => db.collection("users").list.find((u) => u.username === name), work = async (who, id, fn = "openSystem") => (await call("/work/call", key[who], { fn, args: [id, "Tab", 1] }))[0];
  return { db, clock, store, access, call, key, user, work, log: db.collection("activityLogs").list };
}
const on = (system, more) => ({ system, on: true, ...more }), off = (system) => ({ system, on: false });

test("rules: role default, custom allowed, custom blocked, expiry, inactive system", () => {
  const role = BUILTIN.find((r) => r.name === "Data Entry Operator"), user = { username: "d", role: role.name, status: "Active" }, system = { _id: A, status: "Live", depts: ["QC"] };
  const may = (entry, more) => permissionsOf({ user, role, system, entry, now: Date.parse("2027-01-02T06:00:00Z"), ...more }).join();
  assert.equal(may(null), "", "a system is OFF until it is assigned");
  assert.equal(may({ on: true }), "view,add,edit"); assert.equal(may({ on: false, allow: ["view"] }), "");
  assert.equal(may({ on: true, allow: ["export"], block: ["edit"] }), "view,add,export");
  assert.equal(may({ on: true, allow: ["edit"], block: ["edit"] }), "view,add", "a block wins over an allow");
  assert.equal(may({ on: true, block: ["view"] }), "", "without View nothing is left");
  assert.equal(may(null, { role: { ...role, systems: [A] } }), "view,add,edit"); assert.equal(may({ on: false }, { role: { ...role, systems: [A] } }), "", "OFF for the person beats the role");
  assert.equal(may({ on: true, until: "2027-01-02" }), "view,add,edit"); assert.equal(may({ on: true, until: "2027-01-01" }), "");
  assert.equal(may({ on: true }, { system: { ...system, status: "Inactive" } }), ""); assert.equal(may({ on: true }, { user: { ...user, status: "Blocked" } }), "");
  const manager = BUILTIN.find((r) => r.name === "Manager");
  assert.equal(may(null, { role: manager, user: { ...user, role: "Manager", dept: "QC" } }), "view,export,approve"); assert.equal(may(null, { role: manager, user: { ...user, role: "Manager", dept: "HR" } }), "");
  assert.equal(permissionsOf({ user: { username: "o", role: "Owner" } }).length, PERMISSIONS.length);
  assert.equal(may(null, { user: { ...user, canWork: true } }), "view,add,edit"); assert.equal(may({ on: false }, { user: { ...user, canWork: true } }), ""); assert.equal(may(null, { user: { ...user, canWork: true }, system: { _id: "bot", kind: "app" } }), "", "the old switch never opens the bot");
});

test("rules: who may change whom", () => {
  const u = (username, role) => ({ username, role }), [o, o2, a, a2, e] = [u("o", "Owner"), u("o2", "Owner"), u("a", "Admin"), u("a2", "Admin"), u("e", "Employee")];
  const may = (x, y) => mayChangeAccess(x, y);
  assert.deepEqual([may(o, o), may(o, o2), may(o, a), may(o, e), may(a, a), may(a, a2), may(a, o), may(a, e), may(e, e), may(e, a)], [false, true, true, true, false, false, false, true, false, false]);
  assert.deepEqual([mayGiveRole(o, "Admin"), mayGiveRole(a, "Admin"), mayGiveRole(a, " OWNER "), mayGiveRole(a, "PC"), mayGiveRole(e, "PC")], [true, false, false, true, false]);
});

test("a non-admin gets 403 on every admin address, a visitor 401", async (t) => {
  const { call, key, db } = await setup(t), before = JSON.stringify(db.collection("users").list);
  for (const path of ["/listUsers", "/createUser", "/updateUser", "/setUserStatus", "/deleteUser", "/access/roles", "/access/systems", "/access/user", "/access/save", "/access/activity", "/adminThing"]) {
    assert.equal((await call(path, "", { username: "emp" }))[0], 401, path);
    for (const who of ["emp", "deo"]) assert.equal((await call(path, key[who], { username: who, role: "Admin", changes: [on(A)] }))[0], 403, path);
  }
  assert.equal(JSON.stringify(db.collection("users").list), before); assert.equal(db.collection("userSystemAccess").list.length, 0);
  assert.equal((await call("/adminThing", key.owner))[0], 200); assert.equal((await call("/adminThing", key.admin1))[0], 200);
});

test("a Data Entry Operator with 2 systems sees only those 2; switching one OFF works at once, in the same login", async (t) => {
  const { call, key, work } = await setup(t);
  assert.deepEqual([await work("deo", A), await work("deo", B), await work("deo", C)], [403, 403, 403]);
  assert.equal((await call("/access/save", key.admin1, { username: "deo", changes: [on(A), on(B)] }))[1].changed, 2);
  assert.deepEqual((await call("/access/me", key.deo))[1].systems.map((s) => [s.name, s.permissions.join()]), [["Alpha FMS", "view,add,edit"], ["Beta Checklist", "view,add,edit"]]);
  assert.deepEqual([await work("deo", A), await work("deo", B), await work("deo", C), await work("deo", undefined), await work("deo", { $ne: 1 })], [200, 200, 403, 403, 403]);
  await call("/access/save", key.admin1, { username: "deo", changes: [off(A)] });
  assert.deepEqual([await work("deo", A), await work("deo", B)], [403, 200]);
  await call("/access/save", key.admin1, { username: "deo", changes: [{ system: B, reset: true }] }); assert.equal(await work("deo", B), 403);
});

test("a custom block wins over the role, for changing too; access ends after its last day", async (t) => {
  const { call, key, work, clock } = await setup(t);
  await call("/access/save", key.admin1, { username: "emp", changes: [on(A, { allow: ["edit"], block: ["edit"] }), on(B, { until: "2027-01-02" })] });
  assert.deepEqual([await work("emp", A), await work("emp", A, "saveRow"), await work("emp", A, "saveStep"), await work("emp", B, "saveRow")], [200, 403, 403, 200]);
  clock.now += 86400_000; assert.equal(await work("emp", B), 403);
  assert.equal((await call("/access/user", key.admin1, { username: "emp" }))[1].systems.find((s) => s.id === B).expired, true);
});

test("an Admin cannot change the own, another Admin's or the Owner's access, even with a direct call", async (t) => {
  const { call, key, user, db } = await setup(t), before = JSON.stringify(db.collection("users").list);
  for (const username of ["admin1", "admin2", "owner"]) {
    for (const [path, body] of [["/access/save", { changes: [off(A)] }], ["/setUserStatus", { status: "Blocked" }], ["/deleteUser", { confirm: username }], ["/updateUser", { role: "Employee" }], ["/updateUser", { role: "Owner" }], ["/updateUser", { status: "Blocked" }], ["/updateUser", { canWork: true }]])
      if (!(path === "/updateUser" && body.role === "Owner" && username === "owner")) assert.equal((await call(path, key.admin1, { username, ...body }))[0], 403, `${path} ${username}`);
  }
  for (const username of ["admin2", "owner"]) assert.equal((await call("/updateUser", key.admin1, { username, password: "taken-over1" }))[0], 403);
  for (const role of ["Admin", "Owner", "oWnEr "]) { assert.equal((await call("/updateUser", key.admin1, { username: "emp", role }))[0], 403); assert.equal((await call("/createUser", key.admin1, { username: "new", password: "word-1234", role }))[0], 403); }
  assert.equal(JSON.stringify(db.collection("users").list), before);
  assert.equal((await call("/updateUser", key.admin1, { username: "admin1", fullName: "New Name", role: "Admin", status: "Active", canWork: false }))[1].ok, true); assert.equal(user("admin1").fullName, "New Name");
  assert.equal((await call("/updateUser", key.admin1, { username: "emp", role: "pc" }))[1].ok, true); assert.equal(user("emp").role, "PC");
  assert.match((await call("/updateUser", key.admin1, { username: "emp", role: "King" }))[1].error, /does not exist/);
  const list = (await call("/listUsers", key.admin1))[1]; assert.deepEqual(list.users.map((u) => u.mayChange), [false, false, false, true, true]); assert.ok(!list.roles.includes("Admin") && list.roles.includes("PC")); assert.doesNotMatch(JSON.stringify(list), /scrypt|password/);
});

test("the Owner changes Admins; the last active Owner stays", async (t) => {
  const { call, key, user } = await setup(t, [person("owner2", "Owner")]);
  assert.equal((await call("/updateUser", key.owner, { username: "admin2", role: "Employee" }))[1].ok, true); assert.equal((await call("/adminThing", key.admin2))[0], 403, "demoted in the same login");
  for (const body of [{ role: "Admin" }, { status: "Blocked" }]) assert.equal((await call("/updateUser", key.owner, { username: "owner", ...body }))[0], 403);
  // Both remove each other at the same moment: one of them has to stay.
  await Promise.all([call("/setUserStatus", key.owner, { username: "owner2", status: "Blocked" }), call("/updateUser", key.owner2, { username: "owner", role: "Employee" })]);
  assert.equal(["owner", "owner2"].filter((n) => user(n).role === "Owner" && user(n).status === "Active").length, 1);
});

test("blocking and deleting end the login at once; deleting needs the user ID and keeps the record", async (t) => {
  const { call, key, user, db } = await setup(t), me = async (who) => (await call("/access/me", key[who]))[0];
  assert.equal(await me("emp"), 200); await call("/setUserStatus", key.admin1, { username: "emp", status: "Blocked" }); assert.equal(await me("emp"), 401);
  await call("/setUserStatus", key.admin1, { username: "emp", status: "Active" }); assert.equal(await me("emp"), 401, "the old login does not come back");
  for (const confirm of [undefined, "DEO", "x"]) assert.match((await call("/deleteUser", key.admin1, { username: "deo", confirm }))[1].error, /Type the user ID/);
  assert.equal(await me("deo"), 200); assert.equal((await call("/deleteUser", key.admin1, { username: "deo", confirm: "deo" }))[1].ok, true);
  assert.equal(await me("deo"), 401); assert.equal(user("deo").deleted, true); assert.equal((await call("/loginUser", "", { loginId: "deo", password: PASSWORD }))[1].ok, false);
  assert.ok(!(await call("/listUsers", key.owner))[1].users.some((u) => u.username === "deo")); assert.match((await call("/createUser", key.owner, { username: "deo", password: "word-1234" }))[1].error, /deleted user/);
  const [, r] = await call("/loginUser", "", { loginId: "emp", password: PASSWORD }); assert.equal(r.ok, true);
  await call("/logoutUser", r.token); assert.equal((await call("/access/me", r.token))[0], 401); assert.equal(db.collection("users").list.length, 5);
});

test("a user ID or email belongs to one person only", async (t) => {
  const { call, key } = await setup(t), add = async (b) => (await call("/createUser", key.admin1, { password: "word-1234", ...b }))[1];
  assert.equal((await add({ username: "EMP" })).ok, false); assert.equal((await add({ username: "n1", email: "Emp@x.in" })).ok, false); assert.equal((await add({ username: "n1", email: "owner" })).ok, false);
  assert.equal((await call("/updateUser", key.admin1, { username: "emp", email: "deo@x.in" }))[1].ok, false); assert.equal((await add({ username: "n1", email: "n1@x.in" })).ok, true);
});

test("the Activity Log has who, what, old and new value, never a password, and no way to change it", async (t) => {
  const { call, key, log, clock } = await setup(t);
  await call("/updateUser", key.admin1, { username: "emp", role: "PC", password: "Brand-New-9" }); await call("/access/save", key.admin1, { username: "emp", changes: [on(A, { block: ["export"] })] });
  await call("/access/save", key.admin1, { username: "emp", changes: [on(A, { block: ["export"] })] }); // nothing new
  assert.equal(log.length, 2); assert.deepEqual([log[0].by, log[0].target, log[0].at.getTime()], ["admin1", "emp", clock.now]);
  assert.deepEqual(log[0].changes, [{ field: "role", from: "Employee", to: "PC" }, { field: "password", from: "", to: "changed" }]); assert.deepEqual(log[1].changes, [{ field: "Alpha FMS", from: "role default", to: "ON; blocked: export" }]);
  assert.doesNotMatch(JSON.stringify(log), /Brand-New|scrypt/); assert.equal((await call("/access/activity", key.owner))[1].entries.length, 2);
});

test("access/save: wrong input saves nothing", async (t) => {
  const { call, key, db } = await setup(t), save = async (changes, username = "emp") => (await call("/access/save", key.owner, { username, changes }))[0];
  assert.deepEqual([await save([on(A), on("nope")]), await save([{ system: A }]), await save([on(A, { until: "tomorrow" })]), await save([]), await save("x"), await save([on({ $ne: 1 })]), await save([on(A)], { $ne: 1 })], [400, 400, 400, 400, 400, 400, 404]);
  assert.equal(db.collection("userSystemAccess").list.length, 0);
});

test("migration: backup first, one Owner, every login and every old right stays, and it can run again", async () => {
  const users = [person("boss", "Admin", { _id: 1 }), person("w", "Employee", { _id: 2, canWork: true }), person("e", "Employee", { _id: 3 })], db = fakeDb({ users: structuredClone(users) }), now = new Date("2027-01-02T06:00:00Z");
  const systems = [{ id: A, name: "One", depts: ["QC"] }, { id: A, name: "Two", depts: ["HR"] }, { id: null, name: "No Link", depts: [] }];
  for (const owner of ["nobody", "e"]) await assert.rejects(migrate(db, { owner, systems, now }), /[Nn]othing was changed/);
  assert.equal(db.collection("roles").list.length, 0);
  const done = await migrate(db, { owner: "boss", systems, now });
  assert.deepEqual(db.collection(done.backup).list, users); assert.deepEqual(db.collection("users").list, [{ ...users[0], role: "Owner" }, { ...users[1], scope: "all" }, { ...users[2], scope: "all" }]); assert.ok(isHashed(users[0].password));
  assert.deepEqual(db.collection("systems").list.map((s) => [s._id, s.name]), [["bot", "Marketing Automation Bot"], [A, "One + Two"], ["name-no-link", "No Link"]]);
  db.collection("systems").list[1].status = "Inactive"; const before = JSON.stringify([db.collection("users").list, db.collection("systems").list, db.collection("activityLogs").list]);
  assert.deepEqual(await migrate(db, { owner: "e", systems, now: new Date() }), { users: 3, backup: null, owner: null, systems: 0, keep: 0 });
  assert.equal(JSON.stringify([db.collection("users").list, db.collection("systems").list, db.collection("activityLogs").list]), before);
});

test("whose scores: role, own setting, missing link", () => {
  const u = (more) => ({ username: "x", role: "x", status: "Active", ...more }), role = (data) => ({ data });
  assert.deepEqual([scopeOf(u(), role("own")).scope, scopeOf(u({ employee: "ASHA" }), role("own")).scope, scopeOf(u({ employee: "ASHA", scope: "all" }), role("own")).scope, scopeOf(u({ dept: "QC" }), role("department")).scope, scopeOf(u(), null).scope, scopeOf(u({ status: "Blocked", scope: "all" }), role("all")).scope, scopeOf({ role: "Admin", status: "Active", scope: "none" }).scope], ["none", "own", "all", "department", "none", "none", "all"]);
  assert.deepEqual([maySee({ scope: "own", employee: "Asha" }, " ASHA ", "QC"), maySee({ scope: "own", employee: "Asha" }, "Ravi", "QC"), maySee({ scope: "department", dept: "Market & Sales" }, "Ravi", "MARKET & SALES"), maySee({ scope: "none" }, "Ravi", "QC")], [true, false, true, false]);
});

test("the scores leave the server only for those who may see them", async (t) => {
  const raw = [["ASHA", "QC"], ["RAVI", "HR"], ["NINA", "QC"]].map(([name, dept]) => ({ name, dept, date: "01/12/2026", planned: 1, actual: 1, late: 0, onTime: 1, pending: 0, active: "Active" }));
  const info = { next: async () => null }, db = { listCollections: () => info, collection: () => ({ estimatedDocumentCount: async () => 3, find: () => ({ sort: () => ({ limit: () => info }) }) }) }, store = createStore(() => db, "scoring", async function* () { yield* raw; }), app = express();
  let see; app.use(express.json()); app.post("/getData", (q, r) => store.handleGetData(q, r, see));
  const server = app.listen(0); t.after(() => server.close()); await new Promise((r) => server.once("listening", r));
  const get = async (s, version) => { see = s; return (await fetch(`http://127.0.0.1:${server.address().port}/getData`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version }) })).json(); };
  const names = async (s) => (await get(s)).rows.map((r) => r.name).join();
  assert.deepEqual([await names({ scope: "all" }), await names({ scope: "department", dept: "qc" }), await names({ scope: "own", employee: "Ravi" }), await names({ scope: "none" })], ["ASHA,RAVI,NINA", "ASHA,NINA", "RAVI", ""]);
  const own = await get({ scope: "own", employee: "Ravi" }); assert.equal((await get({ scope: "own", employee: "Ravi" }, own.version)).unchanged, true);
  assert.equal((await get({ scope: "own", employee: "Asha" }, own.version)).rows[0].name, "ASHA", "another person's version is not taken for the same"); assert.equal((await get({ scope: "all" }, own.version)).rows.length, 3);
});

test("the list of systems: only what the person may open, and links only with it", async (t) => {
  const { call, key } = await setup(t, [person("look", "CO")]), systems = async (who) => Object.values((await call("/getDepartmentSystems", key[who]))[1].groups).flat().map((s) => [s.name, s.permissions.length > 0, !!s.fileUrl]);
  assert.equal((await call("/getDepartmentSystems", ""))[0], 401); assert.deepEqual(await systems("emp"), []); assert.equal((await systems("owner")).length, 3);
  assert.deepEqual(await systems("look"), [["Alpha FMS", false, false], ["Beta Checklist", false, false], ["Gamma", false, false]], "who sees all scores sees the numbers, not the links");
  await call("/access/save", key.owner, { username: "look", changes: [on(A), off(B)] }); await call("/access/save", key.owner, { username: "emp", changes: [on(A)] });
  assert.deepEqual(await systems("look"), [["Alpha FMS", true, true], ["Gamma", false, false]]); assert.deepEqual(await systems("emp"), [["Alpha FMS", true, true]]);
});

test("a custom role: made, given, renamed and deleted without any code; never an Admin role", async (t) => {
  const { call, key, user, work } = await setup(t), save = (b, who = "admin1") => call("/access/saveRole", key[who], { data: "own", perms: ["view"], systems: [A], ...b });
  const [, made] = await save({ name: "Store Helper", adminPanel: true }); assert.equal(made.id, "store-helper");
  await call("/updateUser", key.admin1, { username: "emp", role: "Store Helper" }); assert.equal(await work("emp", A), 200); assert.equal(await work("emp", A, "saveRow"), 403); assert.equal((await call("/adminThing", key.emp))[0], 403);
  assert.equal((await save({ id: "store-helper", name: "Store Team", perms: ["view", "edit"] }))[1].id, "store-team"); assert.equal(user("emp").role, "Store Team"); assert.equal(await work("emp", A, "saveRow"), 200);
  for (const name of ["Owner", " admin ", "A-d-m-i-n", "ADMIN!"]) assert.equal((await save({ name }))[0], name === "A-d-m-i-n" ? 200 : 403, name);
  assert.deepEqual([(await save({ name: "PC" }))[0], (await save({ name: "हिंदी" }))[0], (await save({ id: "admin", name: "Admin", perms: [] }, "owner"))[0], (await save({ id: "pc", name: "Other" }))[0], (await save({ name: "Z", data: "x" }))[0]], [400, 400, 403, 400, 400]);
  assert.match((await call("/access/deleteRole", key.admin1, { id: "store-team" }))[1].error, /1 user has this role/); await call("/updateUser", key.admin1, { username: "emp", role: "Employee" });
  assert.equal((await call("/access/deleteRole", key.admin1, { id: "store-team" }))[0], 200); assert.equal((await call("/access/deleteRole", key.owner, { id: "pc" }))[0], 400);
});

test("Systems Master: new systems are OFF, Inactive closes, a new sheet link keeps the access", async (t) => {
  const { call, key, work, db, access } = await setup(t), link = (id) => `https://docs.google.com/spreadsheets/d/${id}/edit`, save = (b) => call("/access/saveSystem", key.admin1, { name: "New FMS", depts: ["QC"], status: "Live", ...b });
  const [, made] = await save({ status: "Planned" }); assert.match(made.id, /^own-new-fms/); assert.ok((await call("/access/user", key.admin1, { username: "deo" }))[1].systems.some((s) => s.id === made.id && !s.permissions.length));
  await call("/access/save", key.admin1, { username: "deo", changes: [on(made.id)] }); assert.equal((await call("/access/me", key.deo))[1].systems.length, 0, "Planned cannot be opened yet");
  const D = "d".repeat(30), [, moved] = await save({ id: made.id, link: link(D) }); assert.equal(moved.id, D); assert.deepEqual((await call("/access/me", key.deo))[1].systems.map((s) => s.id), [D]); assert.ok((await access.catalog([])).some((s) => s.id === D));
  await save({ id: D, link: link(D), status: "Inactive" }); assert.equal((await call("/access/me", key.deo))[1].systems.length, 0);
  await call("/access/save", key.admin1, { username: "deo", changes: [on(A)] }); assert.equal(await work("deo", A), 200);
  await save({ id: A, name: "Alpha renamed", link: link(A), status: "Inactive" }); assert.equal(await work("deo", A), 403); assert.ok(!(await access.catalog([{ id: A, name: "Alpha FMS" }])).length);
  await save({ id: A, name: "Alpha renamed", link: link(A) }); await access.addSystems([{ id: A, name: "Alpha FMS", depts: ["HR"], fileUrl: link(A) }]);
  const s = db.collection("systems").list.find((x) => x._id === A); assert.deepEqual([s.name, s.depts], ["Alpha renamed", ["HR"]], "what was changed here stays, the rest follows the sheet");
  assert.deepEqual([(await save({ id: A, name: "Alpha renamed", link: link(B) }))[0], (await save({ name: "X", link: "javascript:alert(1)" }))[0], (await save({ name: "gamma" }))[0], (await save({ name: "Y", status: "On" }))[0], (await save({ name: "Y", link: link(B) }))[0]], [400, 400, 400, 400, 400]);
});

test("bulk: changes who may be changed, and names the others", async (t) => {
  const { call, key, user } = await setup(t), bulk = async (b) => (await call("/bulkUsers", key.admin1, { usernames: ["emp", "deo", "admin2", "admin1", "owner", "nobody"], ...b }))[1];
  for (const b of [{ what: "give", systems: [A] }, { what: "remove", systems: [A] }, { what: "role", role: "PC" }, { what: "block" }]) { const r = await bulk(b); assert.deepEqual(r.done, ["emp", "deo"], b.what); assert.deepEqual(r.skipped.map((x) => x.username), ["admin2", "admin1", "owner", "nobody"]); assert.ok(r.skipped.every((x) => x.reason)); }
  assert.deepEqual([user("emp").role, user("deo").status, user("admin2").status], ["PC", "Blocked", "Active"]); assert.equal((await bulk({ what: "role", role: "Owner" })).done.length, 0); assert.equal((await bulk({ what: "constructor" })).ok, false);
});

test("a password from the Admin has to be changed before anything else works", async (t) => {
  const { call, key, log } = await setup(t), login = async (loginId, password) => (await call("/loginUser", "", { loginId, password }))[1];
  for (const password of ["short1", "onlyletters", "12345678", ""]) assert.equal((await call("/createUser", key.admin1, { username: "new", password }))[1].ok, false);
  assert.equal((await call("/createUser", key.admin1, { username: "new", password: "First-123", employee: "ASHA" }))[1].ok, true);
  const r = await login("new", "First-123"); assert.equal(r.user.mustChange, true); assert.equal((await call("/getDepartmentSystems", r.token))[0], 401); assert.equal((await call("/access/me", r.token))[0], 200);
  for (const [current, next] of [["wrong", "Second-123"], ["First-123", "weak"], ["First-123", "First-123"]]) assert.equal((await call("/changePassword", r.token, { current, next }))[1].ok, false);
  assert.equal((await call("/changePassword", r.token, { current: "First-123", next: "Second-123" }))[1].ok, true); assert.equal((await call("/getDepartmentSystems", r.token))[0], 200);
  assert.equal((await login("new", "First-123")).ok, false); assert.equal((await login("new", "Second-123")).user.mustChange, false); assert.equal((await call("/changePassword", "", {}))[0], 401);
  assert.equal((await call("/updateUser", key.admin1, { username: "emp", employee: "asha" }))[1].ok, false, "one employee, one user"); assert.doesNotMatch(JSON.stringify(log), /First-123|Second-123/);
});

test("overview, preview and the search of the Activity Log", async (t) => {
  const { call, key, clock } = await setup(t); await call("/setUserStatus", key.admin1, { username: "emp", status: "Blocked" }); clock.now += 1000; await call("/access/save", key.admin1, { username: "deo", changes: [on(A)] });
  const o = (await call("/access/overview", key.owner))[1]; assert.deepEqual([o.users, o.active, o.blocked, o.roles, o.live, o.recent.length], [5, 4, 1, 9, 4, 2]);
  const p = (await call("/access/preview", key.owner, { username: "deo" }))[1]; assert.deepEqual([p.systems.map((s) => s.name), p.adminPanel, p.see], [["Alpha FMS"], false, { scope: "none", missing: "employee" }]);
  const find = async (b) => (await call("/access/activity", key.owner, b))[1]; assert.equal((await find({ q: "alpha" })).entries.length, 1); assert.equal((await find({ q: ".*" })).entries.length, 0);
  const one = await find({ limit: 1 }); assert.equal(one.more, true); assert.equal((await find({ before: one.entries[0].at })).entries[0].target, "emp");
  for (const path of ["/access/overview", "/access/preview", "/access/saveRole", "/access/saveRoleAccess", "/access/deleteRole", "/access/saveSystem", "/bulkUsers"]) { assert.equal((await call(path, key.deo, {}))[0], 403); assert.equal((await call(path, ""))[0], 401); }
});
test("bulk: an Admin has every system already, so the Owner's bulk access skips them", async (t) => {
  const { call, key } = await setup(t), [, r] = await call("/bulkUsers", key.owner, { what: "give", systems: [A], usernames: ["emp", "admin1"] });
  assert.deepEqual(r.done, ["emp"]); assert.match(r.skipped[0].reason, /every system/);
});

test("one role, different rights in each system: enforced at once by the server, and logged", async (t) => {
  const { call, key, work, log } = await setup(t), save = (changes, who = "admin1", id = "data-entry-operator") => call("/access/saveRoleAccess", key[who], { id, changes });
  assert.equal((await save([{ system: A, on: true, perms: ["view"] }, { system: C, on: true, perms: ["view", "edit"] }]))[1].changed, 2);
  assert.equal(await work("deo", A, "listRows"), 200); assert.equal(await work("deo", A, "saveRow"), 403);
  assert.equal(await work("deo", C, "saveRow"), 200);
  const last = log.at(-1);
  assert.equal(last.action, "role access changed"); assert.equal(last.by, "admin1"); assert.deepEqual(last.changes.map((c) => c.to), ["ON: view", "ON: view, edit"]);
  // the same again changes nothing, and OFF closes it in the same login
  assert.equal((await save([{ system: A, on: true, perms: ["view"] }]))[1].changed, 0);
  await save([{ system: C, on: false }]); assert.equal(await work("deo", C, "listRows"), 403);
  // refused: no View, unknown system, fixed roles, a person without the Admin Panel
  assert.equal((await save([{ system: C, on: true, perms: ["edit"] }]))[0], 400); assert.equal((await save([{ system: "nothing", on: true, perms: ["view"] }]))[0], 400);
  for (const id of ["owner", "admin"]) assert.equal((await save([{ system: A, on: false }], "admin1", id))[0], 403);
  assert.equal((await save([{ system: A, on: true, perms: ["view", "edit"] }], "deo"))[0], 403);
});
