import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import registerEmployeeStatusRoutes, { createEmployeeStatus, sheetStatus } from "../employeeStatus.js";
import { createStore } from "../assistant/data.js";
import { adminOnly } from "../users.js";

console.log = () => {};
const SHEET = [["ASHA ", "Active"], ["RAVI", "Active"], ["MOHIT", "#N/A"], ["OLD", "Inactive"]];
// The few MongoDB filters that match() makes.
const fits = (d, q) => Object.entries(q).every(([k, v]) => (k === "$and" ? v.every((x) => fits(d, x)) : k === "$or" ? v.some((x) => fits(d, x)) : v.$not ? !v.$not.test(d[k]) : v.$in ? v.$in.includes(d[k]) : !v.$nin.includes(d[k])));

async function setup(t) {
  const saved = [], docs = SHEET.map(([n, s]) => ({ "Person Name": n, "ACTIVE / NOT ACTIVE": s }));
  const db = {
    listCollections: () => ({ next: async () => ({ info: { uuid: "u" } }) }),
    collection: (name) => (name === "employeeStatus" ? {
      find: () => ({ toArray: async () => saved }), deleteOne: async (q) => { const i = saved.findIndex((x) => x.key === q.key); if (i >= 0) saved.splice(i, 1); },
      updateOne: async (q, { $set }) => { const d = saved.find((x) => x.key === q.key); if (d) Object.assign(d, $set); else saved.push({ ...$set }); },
    } : name === "employeeList" ? { findOne: async () => ({ people: [...SHEET.map(([n, s]) => ({ name: n.trim(), dept: "MIS", days: 1, sheet: sheetStatus(s) })), { name: "NEW", dept: "", days: 0, sheet: "Active" }] }) }
      : { estimatedDocumentCount: async () => 4, distinct: async (k) => docs.map((d) => d[k]), find: () => ({ sort: () => ({ limit: () => ({ next: async () => null }) }) }) }),
  };
  const status = createEmployeeStatus(() => db);
  const store = createStore(() => db, "scoring", async function* (col, match) {
    for (const d of docs) if (fits(d, match)) yield { date: "01/12/2026", name: d["Person Name"], dept: "MIS", planned: 1, active: d["ACTIVE / NOT ACTIVE"] };
  }, status);
  const people = { ["a".repeat(64)]: { username: "boss", role: "Admin" }, ["b".repeat(64)]: { username: "emp", role: "Employee" } };
  const app = express(); app.use(express.json());
  registerEmployeeStatusRoutes(app, { getDb: () => db, status, adminOnly: adminOnly({ user: async (x) => people[x] }), refresh: () => store.refresh() });
  await store.refresh();
  const srv = app.listen(0); t.after(() => { srv.closeAllConnections(); srv.close(); }); await new Promise((r) => srv.once("listening", r));
  const call = async (path, who, body = {}) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(who && { Authorization: `Bearer ${who.repeat(64)}` }) }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  return { saved, store, call, set: async (name, to) => (await call("/setEmployeeStatus", "a", { name, status: to }))[1], rows: () => store.get().rows.map((r) => `${r.name}:${r.active}`) };
}

test("only an Admin can see the doers or change a status", async (t) => {
  const { saved, call } = await setup(t);
  for (const path of ["/setEmployeeStatus", "/doers"]) { assert.equal((await call(path, "", { name: "RAVI", status: "Inactive" }))[0], 401); assert.equal((await call(path, "b", { name: "RAVI", status: "Inactive" }))[0], 403); }
  assert.equal(saved.length, 0);
});

test("Inactive leaves the data at once, stays out after a sync, and can be undone", async (t) => {
  const { saved, store, set, call, rows } = await setup(t), v = store.get().version;
  assert.deepEqual(rows(), ["ASHA:Active", "RAVI:Active", "MOHIT:#N/A"]);
  assert.equal((await set("asha", "Inactive")).ok, true);
  assert.deepEqual(rows(), ["RAVI:Active", "MOHIT:#N/A"]); assert.notEqual(store.get().version, v);
  await store.refresh(); assert.equal(rows().length, 2);
  const d = (await call("/doers", "a"))[1].list; assert.equal(d.length, 5); assert.deepEqual([d[0].name, d[0].status, d[0].sheet, d[0].by], ["ASHA", "Inactive", "Active", "boss"]);
  await set("ASHA", "Active"); assert.equal(rows().length, 3); assert.equal(saved.length, 0); // the sheet decides again
});

test("a doer who is Inactive or without a status in the sheet can be made Active", async (t) => {
  const { set, rows } = await setup(t);
  await set("OLD", "Active"); await set("MOHIT", "Active");
  assert.deepEqual(rows(), ["ASHA:Active", "RAVI:Active", "MOHIT:Active", "OLD:Active"]);
  await set("OLD", "Inactive"); assert.ok(!rows().includes("OLD:Active"));
});

test("wrong input is refused", async (t) => {
  const { saved, call } = await setup(t);
  for (const body of [{ name: "NOBODY", status: "Inactive" }, { name: "RAVI", status: "Gone" }, { name: { $ne: "" }, status: "Inactive" }, {}]) assert.equal((await call("/setEmployeeStatus", "a", body))[1].ok, false);
  assert.equal(saved.length, 0);
});
