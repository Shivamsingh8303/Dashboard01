import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { isoDay, parts, syncErp, toDays } from "../erp/sync.js";
import registerErpRoutes, { summary } from "../erp/route.js";
import { adminOnly } from "../users.js";

const production = [["2026-12-30", "JET", 8, "A", 100.5, 20, 3, 2], ["2026-12-30", "FOLDING FINISH", 64, "A", 90, 0, 2, 1], ["2026-12-31", "FOLDING FINISH", 64, "B", 50, 5, 1, 1], ["2026-12-31", null, null, null, 1, 0, null, 1]];
const inward = [["2026-12-30", "A", "FRESH GOODS", 200, 4, 2], ["2026-12-31", "B", "RF GOODS", 30, 1, 1]];

test("the database follows the year, which starts in April", () => {
  assert.deepEqual(parts("2026-11-01", "2027-01-01"), [{ database: "Decent_2627", from: "2026-11-01", to: "2027-01-01" }]);
  assert.deepEqual(parts("2027-02-10", "2027-04-11"), [{ database: "Decent_2627", from: "2027-02-10", to: "2027-03-31" }, { database: "Decent_2728", from: "2027-04-01", to: "2027-04-11" }]);
  assert.equal(isoDay(Date.parse("2026-12-31T19:00:00Z")), "2027-01-01");
});
test("totals, and only the chosen master", () => {
  const docs = toDays({ production, inward }), s = summary(docs);
  assert.deepEqual(s.total, { inMeter: 230, inTaka: 5, inLots: 3, finMeter: 145, finTaka: 3 }); assert.deepEqual(s.days.map((d) => d.day), ["2026-12-31", "2026-12-30"]);
  assert.deepEqual(s.processes.map((p) => [p.process, p.fresh, p.repeat]), [["JET", 100.5, 20], ["FOLDING FINISH", 140, 5], ["No process", 1, 0]]);
  const b = summary(docs, "B"); assert.deepEqual([b.total.inMeter, b.total.finMeter, b.processes.length, b.masters.length], [30, 55, 1, 1]); assert.ok(b.names.includes("A"));
});

function memory(days = {}) {
  const meta = {};
  return { days, meta, db: { collection: (n) => (n === "erpMeta" ? { findOne: async () => (meta.at ? { ...meta } : null), updateOne: async (q, { $set }) => { Object.assign(meta, $set); } } : {
    bulkWrite: async (ops) => { for (const { replaceOne: r } of ops) days[r.filter._id] = r.replacement; },
    deleteMany: async ({ _id: q }) => { for (const k of Object.keys(days)) if (k >= q.$gte && k <= q.$lte && !q.$nin.includes(k)) delete days[k]; },
    find: (q) => { const list = () => Object.values(days).filter((d) => !q._id || (d._id >= q._id.$gte && d._id <= q._id.$lte)).sort((a, b) => (a._id < b._id ? -1 : 1)); let out = list(); const c = { sort: ({ _id }) => { out = list(); if (_id < 0) out.reverse(); return c; }, limit: () => c, next: async () => out[0] || null, toArray: async () => out }; return c; },
  }) } };
}
const at = Date.parse("2027-01-01T06:00:00Z"), log = () => {};
test("the whole year once a day, then the last 60 days; entries taken out of the ERP go away here too", async () => {
  const m = memory({ "2026-12-29": { _id: "2026-12-29" }, "2026-05-01": { _id: "2026-05-01", kept: 1 } }), asked = [], read = async (p) => { asked.push(p.from); return { production, inward }; };
  await syncErp(m.db, { read, now: () => at, log }); assert.deepEqual(Object.keys(m.days).sort(), ["2026-12-30", "2026-12-31"]);
  m.days["2026-05-01"] = { _id: "2026-05-01" }; await syncErp(m.db, { read, now: () => at + 1800_000, log }); assert.deepEqual(asked, ["2026-04-01", "2026-11-02"]); assert.ok(m.days["2026-05-01"]);
});
test("when the ERP does not answer, or says nothing, the old numbers and their time stay", async () => {
  const m = memory({ "2026-12-29": { _id: "2026-12-29" } });
  await assert.rejects(syncErp(m.db, { read: async () => { throw new Error("no server"); }, now: () => at, log }), /no server/);
  await assert.rejects(syncErp(m.db, { read: async () => ({ production: [], inward: [] }), now: () => at, log }), /no days/);
  assert.deepEqual([Object.keys(m.days), m.meta.at], [["2026-12-29"], undefined]);
});
test("only an Admin sees the ERP numbers", async (t) => {
  const m = memory(Object.fromEntries(toDays({ production, inward }).map((d) => [d._id, d]))), app = express(); app.use(express.json());
  registerErpRoutes(app, { getDb: () => m.db, adminOnly: adminOnly({ user: async (x) => ({ username: "u", role: x[0] === "a" ? "Admin" : "Employee" }) }) });
  const srv = app.listen(0); t.after(() => { srv.closeAllConnections(); srv.close(); }); await new Promise((r) => srv.once("listening", r));
  const call = async (who, body = {}) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/erp`, { method: "POST", headers: { "Content-Type": "application/json", ...(who && { Authorization: `Bearer ${who.repeat(64)}` }) }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  assert.equal((await call(""))[0], 401); assert.equal((await call("b"))[0], 403);
  const [, r] = await call("a"); assert.deepEqual([r.from, r.to, r.total.inMeter], ["2026-12-25", "2026-12-31", 230]);
  assert.equal((await call("a", { from: "2026-12-31", to: "2026-12-31" }))[1].total.inMeter, 30); assert.equal((await call("a", { from: { $gt: "" }, to: "x", master: {} }))[1].total.inMeter, 230);
  assert.equal((await call("a", { from: "2026-12-31", to: "2026-12-01" }))[1].ok, false);
});
