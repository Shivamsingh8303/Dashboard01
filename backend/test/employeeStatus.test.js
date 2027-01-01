import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import registerEmployeeStatusRoutes, { createEmployeeStatus } from "../employeeStatus.js";
import { createStore } from "../assistant/data.js";
import { adminOnly } from "../users.js";

console.log = () => {};
async function setup(t) {
  const saved = [];
  const db = {
    listCollections: () => ({ next: async () => ({ info: { uuid: "u" } }) }),
    collection: (name) => (name === "employeeStatus" ? {
      find: () => ({ toArray: async () => saved }), findOne: async (q) => saved.find((x) => x.key === q.key) || null,
      updateOne: async (q, { $set }) => { const d = saved.find((x) => x.key === q.key); if (d) Object.assign(d, $set); else saved.push({ ...$set }); },
    } : { estimatedDocumentCount: async () => 3, find: () => ({ sort: () => ({ limit: () => ({ next: async () => null }) }) }) }),
  };
  const status = createEmployeeStatus(() => db);
  const store = createStore(() => db, "scoring", async function* () {
    for (const [name, active] of [["ASHA ", "Active"], ["RAVI", "Active"], ["MOHIT", "#N/A"]]) yield { date: "01/12/2026", name, dept: "MIS", planned: 1, active };
  }, status);
  const people = { ["a".repeat(64)]: { username: "boss", role: "Admin" }, ["b".repeat(64)]: { username: "emp", role: "Employee" } };
  const app = express(); app.use(express.json());
  registerEmployeeStatusRoutes(app, { getDb: () => db, status, adminOnly: adminOnly({ user: async (x) => people[x] }), refresh: () => store.refresh(), findEmployee: (n) => store.get()?.rows.find((r) => r.name.toUpperCase() === n.toUpperCase()) });
  await store.refresh();
  const srv = app.listen(0); t.after(() => { srv.closeAllConnections(); srv.close(); }); await new Promise((r) => srv.once("listening", r));
  const call = async (path, who, body = {}) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(who && { Authorization: `Bearer ${who.repeat(64)}` }) }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  return { saved, store, status, call, rows: () => store.get().rows.map((r) => `${r.name}:${r.active}`) };
}

test("only an Admin can change or see who is Inactive", async (t) => {
  const { saved, call } = await setup(t);
  for (const path of ["/setEmployeeStatus", "/inactiveEmployees"]) { assert.equal((await call(path, "", { name: "RAVI", status: "Inactive" }))[0], 401); assert.equal((await call(path, "b", { name: "RAVI", status: "Inactive" }))[0], 403); }
  assert.equal(saved.length, 0);
});

test("Inactive leaves the data at once, stays out after a sync, and can be undone", async (t) => {
  const { store, status, call, rows } = await setup(t), v = store.get().version;
  assert.equal((await call("/setEmployeeStatus", "a", { name: "asha", status: "Inactive" }))[1].ok, true);
  assert.deepEqual(rows(), ["RAVI:Active", "MOHIT:#N/A"]); assert.notEqual(store.get().version, v); assert.equal(await status.isInactive(" Asha"), true);
  await store.refresh(); assert.equal(rows().length, 2);
  const [, r] = await call("/inactiveEmployees", "a"); assert.deepEqual(r.list.map((x) => [x.name, x.dept, x.by]), [["ASHA", "MIS", "boss"]]);
  await call("/setEmployeeStatus", "a", { name: "ASHA", status: "Active" });
  assert.deepEqual(rows(), ["ASHA:Active", "RAVI:Active", "MOHIT:#N/A"]); assert.deepEqual((await call("/inactiveEmployees", "a"))[1].list, []);
});

test("a person without a status in the sheet can be made Active; wrong input is refused", async (t) => {
  const { saved, call, rows } = await setup(t);
  await call("/setEmployeeStatus", "a", { name: "MOHIT", status: "Active" }); assert.ok(rows().includes("MOHIT:Active"));
  for (const body of [{ name: "NOBODY", status: "Inactive" }, { name: "RAVI", status: "Gone" }, { name: { $ne: "" }, status: "Inactive" }, {}]) assert.equal((await call("/setEmployeeStatus", "a", body))[1].ok, false);
  assert.equal(saved.length, 1);
});
