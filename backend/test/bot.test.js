import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import registerBotRoutes from "../bot.js";

const GOOD = "a".repeat(64), OTHER = "b".repeat(64);
async function setup(t, { email = "bot@x.in", password = "right" } = {}) {
  const seen = { logins: 0, valid: "t1", bodies: [] }, bot = express(), app = express(), state = { user: { username: "boss", role: "Owner" } };
  bot.post("/api/login", express.json(), (q, r) => { seen.logins++; if (q.body.password !== "right") return r.status(401).json({ error: "wrong" }); r.cookie("bsm_login", seen.valid, { httpOnly: true }).json({ name: "Bot" }); });
  bot.use((q, r, next) => { seen.cookie = q.headers.cookie; seen.auth = q.headers.authorization; if (q.headers.cookie !== `bsm_login=${seen.valid}`) return r.status(401).json({ error: "log in" }); next(); });
  bot.get("/api/me", (q, r) => r.json({ name: "Bot", q: q.query.q }));
  bot.get("/api/file", (q, r) => r.type("png").send(Buffer.from([1, 2, 3])));
  bot.post("/api/uploads", (q, r) => { const c = []; q.on("data", (d) => c.push(d)).on("end", () => { seen.bodies.push(Buffer.concat(c)); r.status(201).json({ id: "f", type: q.headers["content-type"] }); }); });
  bot.delete("/api/x", (q, r) => r.status(204).end());
  const up = async (x) => { const s = x.listen(0); t.after(() => { s.closeAllConnections(); s.close(); }); await new Promise((r) => s.once("listening", r)); return `http://127.0.0.1:${s.address().port}`; };
  registerBotRoutes(app, { user: async (k) => (k === GOOD ? state.user : k === OTHER ? { username: "emp", role: "Employee" } : null), may: async (u) => u.role === "Owner", target: await up(bot), email, password });
  const at = `${await up(app)}/automation-api`;
  const open = (token) => fetch(`${at}/session`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
  return { seen, state, at, open, get: (path, cookie = `bsm_dash=${GOOD}`, init = {}) => fetch(at + path, { ...init, headers: { cookie, ...init.headers } }) };
}

test("the dashboard login opens the bot, and nobody else gets in", async (t) => {
  const { seen, state, open, get } = await setup(t);
  assert.deepEqual([(await open("")).status, (await open("c".repeat(64))).status, (await open(OTHER)).status, seen.logins], [401, 401, 403, 0]);
  assert.deepEqual([(await get("/me", "")).status, (await get("/me", `bsm_dash=${OTHER}`)).status, (await get("/me", "bsm_login=t1")).status], [401, 403, 401]);
  const r = await open(GOOD); assert.deepEqual(await r.json(), { ok: true, shared: true }); assert.match(r.headers.get("set-cookie"), /^bsm_dash=a{64}; Path=\/automation-api; HttpOnly; Secure; SameSite=Strict/);
  const me = await get("/me?q=1"); assert.deepEqual(await me.json(), { name: "Bot", q: "1" }); assert.equal(me.headers.get("set-cookie"), null); assert.equal(seen.auth, undefined);
  assert.deepEqual([...new Uint8Array(await (await get("/file")).arrayBuffer())], [1, 2, 3]); assert.equal((await get("/x", undefined, { method: "DELETE" })).status, 204); assert.equal(seen.logins, 1);
  state.user = null; assert.equal((await get("/me")).status, 401, "blocked in the dashboard: out of the bot at once");
});

test("files pass through as they are, and the shared login cannot be changed", async (t) => {
  const { seen, get } = await setup(t), file = Buffer.alloc(300_000, 7);
  const r = await get("/uploads?name=a.png", undefined, { method: "POST", headers: { "content-type": "image/png" }, body: file }); assert.equal(r.status, 201); assert.deepEqual(await r.json(), { id: "f", type: "image/png" }); assert.ok(seen.bodies[0].equals(file));
  for (const path of ["/me/password", "/ME/password/", "/me/%70assword", "/login", "/logout", "/x/../login"]) assert.equal((await get(path, undefined, { method: "POST" })).status, 403, path);
});

test("a login that the bot ended is renewed", async (t) => {
  const { seen, get } = await setup(t); await get("/me"); seen.valid = "t2";
  assert.equal((await get("/me")).status, 200); assert.equal(seen.logins, 2);
  seen.valid = "t3"; assert.equal((await get("/uploads", undefined, { method: "POST", body: "x" })).status, 503); assert.equal(seen.bodies.length, 0); assert.equal((await get("/me")).status, 200);
});

test("without a working bot account its own login page still works", async (t) => {
  for (const options of [{ email: "", password: "" }, { password: "wrong" }]) {
    const { seen, open, get } = await setup(t, options);
    for (let i = 0; i < 5; i++) assert.equal((await (await open(GOOD)).json()).shared, false);
    assert.equal(seen.logins, options.password ? 1 : 0, "a refused password is not tried again and again"); assert.equal((await get("/me")).status, 401);
    const r = await get("/login", undefined, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "right" }) }); assert.match(r.headers.get("set-cookie"), /^bsm_login=t1/);
    assert.equal((await get("/me", `bsm_dash=${GOOD}; bsm_login=t1`)).status, 200);
  }
});
