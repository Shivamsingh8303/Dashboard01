import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import compression from "compression";
import { createStore } from "../assistant/data.js";

console.log = () => {}; console.error = () => {};
async function setup(t, { fail = 0 } = {}) {
  const s = { count: 1, loads: 0, fail, delay: 0 };
  const db = {
    listCollections: () => ({ next: async () => ({ info: { uuid: "u" } }) }),
    collection: () => ({ estimatedDocumentCount: async () => s.count, find: () => ({ sort: () => ({ limit: () => ({ next: async () => ({ finishedAt: "2026-12-25T00:00:00Z" }) }) }) }) }),
  };
  const store = createStore(() => db, "scoring", async function* () {
    s.loads++; const n = s.count; await new Promise((r) => setTimeout(r, s.delay));
    if (s.fail-- > 0) throw new Error("db down");
    for (let i = 0; i < n; i++) yield { date: "01/12/2026", name: "A", dept: "MIS", planned: 1 };
  });
  const app = express(); app.use(compression()); app.use(express.json()); app.post("/getData", (q, r) => store.handleGetData(q, r));
  const srv = await new Promise((r) => { const x = http.createServer(app).listen(0, "127.0.0.1", () => r(x)); });
  t.after(() => { srv.closeAllConnections(); srv.close(); });
  const post = async (body, enc = "br") => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/getData`, { method: "POST", headers: { "content-type": "application/json", "accept-encoding": enc }, body: JSON.stringify(body) }); return { enc: r.headers.get("content-encoding"), ...(await r.json()) }; };
  return { s, store, post };
}
test("many visitors share one load, in every encoding", async (t) => {
  const { s, post } = await setup(t);
  const r = await Promise.all([post({}), post({}, "gzip"), post({}, "identity"), post({})]);
  assert.equal(s.loads, 1); assert.deepEqual(r.map((x) => x.rows.length), [1, 1, 1, 1]); assert.deepEqual(r.map((x) => x.enc), ["br", "gzip", null, "br"]);
});
test("unchanged data is not sent again; changed data is", async (t) => {
  const { s, post } = await setup(t);
  const a = await post({});
  const b = await post({ fresh: true, version: a.version });
  assert.equal(b.unchanged, true); assert.equal(b.rows, undefined); assert.equal(s.loads, 1);
  s.count = 2;
  assert.equal((await post({ fresh: true, version: a.version })).rows.length, 2);
});
test("a refresh asked for during a load gets the newer data", async (t) => {
  const { s, store } = await setup(t);
  s.delay = 30; const first = store.refresh(); await new Promise((r) => setTimeout(r, 10));
  s.count = 3; await Promise.all([store.refresh(), store.refresh()]); await first;
  assert.equal(store.get().rows.length, 3); assert.equal(s.loads, 2);
});
test("a failed load reports the error, then recovers", async (t) => {
  const { post } = await setup(t, { fail: 1 });
  assert.equal((await post({})).error, "db down"); assert.equal((await post({})).ok, true);
});
