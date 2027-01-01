import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import registerConnectorRoutes, { createConnectors } from "../connectors.js";
import { adminOnly } from "../users.js";

const quiet = { error: () => {} }, refuse = (code) => async () => { throw Object.assign(new Error("secret detail"), { code }); };
let now = Date.now();
const parts = (more) => ({
  getDb: () => ({ command: async () => ({ ok: 1 }), collection: () => ({ estimatedDocumentCount: async () => 4, findOne: async () => ({ at: new Date(now).toISOString() }) }) }), getSync: async () => ({ last: { finishedAt: "2026-12-31T00:00:00Z", rows: 9 } }),
  fms: { list: async () => [{ id: "a", name: "A", sheet: true, readAt: 1, error: "", url: "u1" }, { id: "b", name: "RF", sheet: true, readAt: 0, error: "", url: "u2" }, { id: "twice:2", name: "A again", sheet: true, readAt: 1, error: "", url: "u1" }, { id: "no", name: "None", sheet: false }], status: () => ({ reading: null, readAt: "2026-12-31T00:00:00Z" }) },
  account: "robot@x.test", geminiKey: () => "KEY-123", sheet: async () => "Title", gemini: async () => {}, log: quiet, ...more,
});
const run = async (more) => Object.fromEntries((await createConnectors(parts(more))()).list.map((c) => [c.id, c]));

test("every state comes from a real try", async () => {
  const r = await run(); assert.deepEqual(Object.entries(r).filter(([, c]) => c.state !== "ok").map(([k, c]) => [k, c.state]), [["fms", "part"]]);
  assert.deepEqual([r.fms.total, r.fms.read, r.fms.failed.map((f) => f.name)], [2, 1, ["RF"]]); assert.match(r.fms.failed[0].why, /Not read yet/); assert.equal(r.scoring.rows, 9); assert.equal(r.form.saved, 4);
  assert.match((await run({ now: () => now + 3 * 3600_000 })).erp.detail, /office PC/);
});
test("one that fails does not stop the others, and says why without inner details", async () => {
  const r = await run({ sheet: refuse(403), gemini: async () => { throw Object.assign(new Error("KEY-123 bad"), { gemini: 400 }); } });
  assert.match(r.correction.detail, /Not shared/); assert.equal(r.gemini.detail, "Google did not accept the key."); assert.equal(r.database.state, "ok"); assert.doesNotMatch(JSON.stringify(r), /KEY-123|secret detail/);
  assert.equal((await run({ geminiKey: () => "" })).gemini.state, "off"); assert.equal((await run({ getSync: async () => ({ lastError: "x" }) })).scoring.state, "problem");
  assert.equal((await run({ getDb: () => { throw new Error("down"); } })).database.state, "problem");
});
test("the tries are kept for a minute; only an Admin sees them", async (t) => {
  let n = 0; now = 1e12; const check = createConnectors(parts({ now: () => now, gemini: async () => { n++; } }));
  await Promise.all([check(), check()]); await check(); await check(true); assert.equal(n, 1);
  now += 6000; await check(); assert.equal(n, 1); await check(true); assert.equal(n, 2); now += 61_000; await check(); assert.equal(n, 3);
  const app = express(); app.use(express.json());
  registerConnectorRoutes(app, { ...parts(), adminOnly: adminOnly({ user: async (x) => ({ username: "u", role: x[0] === "a" ? "Admin" : "Employee" }) }) });
  const srv = app.listen(0); t.after(() => { srv.closeAllConnections(); srv.close(); }); await new Promise((r) => srv.once("listening", r));
  const code = async (who) => (await fetch(`http://127.0.0.1:${srv.address().port}/connectors`, { method: "POST", headers: who ? { Authorization: `Bearer ${who.repeat(64)}` } : {} })).status;
  assert.deepEqual([await code(""), await code("b"), await code("a")], [401, 403, 200]);
});
