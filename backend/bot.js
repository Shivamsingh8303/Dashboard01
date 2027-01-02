// Marketing Automation Bot without a second login: /automation-api goes through this server to the bot's own server.
// The dashboard login decides who gets in. BOT_EMAIL and BOT_PASSWORD (environment, never in the code) are the bot account
// that this server uses. Without them the bot's own login page is shown, as before.
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { BOT } from "./access/rules.js";

const DASH = "bsm_dash", OWN = "bsm_login", DAY = 86400_000;
const cookie = (req, name) => new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(req.headers.cookie || "")?.[1] || "";
const SEND = ["accept", "accept-language", "content-type", "content-length", "range", "if-none-match", "if-modified-since"];
const GIVE = ["content-type", "content-length", "content-range", "accept-ranges", "content-disposition", "cache-control", "etag", "last-modified", "location", "x-content-type-options", "content-security-policy", "retry-after"];

export default function registerBotRoutes(app, { user, may, target, email = "", password = "", now = Date.now }) {
  let own = null, running = null, refusedAt = -Infinity; // the login of the bot account

  async function logIn() {
    const r = await fetch(`${target}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(100_000) });
    const value = r.headers.getSetCookie().map((c) => new RegExp(`^${OWN}=([^;]+)`).exec(c)?.[1]).find(Boolean);
    await r.body?.cancel();
    if (r.ok && value) return (own = { value, at: now() });
    if (r.status >= 500) throw new Error(`the bot answered ${r.status}`);
    refusedAt = now(); // wrong email or password: not tried again for 15 minutes, because the bot counts wrong tries
    console.error(`[bot] BOT_EMAIL / BOT_PASSWORD were refused (${r.status})`);
    return null;
  }
  // The shared login, or null when there is none.
  async function shared() {
    if (!email || !password || now() - refusedAt < 15 * 60_000) return null;
    if (own && now() - own.at < 6 * DAY) return own; // the bot's logins last 7 days
    return running ||= logIn().finally(() => { running = null; });
  }
  async function visitor(token, res) {
    const who = /^[a-f0-9]{64}$/.test(token) ? await user(token) : null;
    if (!who) { res.status(401).json({ error: "Your dashboard login has ended. Please log in again.", dashboard: true }); return null; }
    if (!await may(who, BOT, "view")) { res.status(403).json({ error: "You are not allowed to open Marketing Automation Bot." }); return null; }
    return who;
  }
  const failed = (res, e) => { console.error("[bot]", e.message); if (!res.headersSent) res.status(502).json({ error: "The bot's server does not answer. Try again in a minute." }); else res.destroy(); };

  // Pictures and links cannot send the login themselves, so the browser keeps it in a cookie that scripts cannot read.
  app.post("/automation-api/session", async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const token = /^Bearer (.+)$/.exec(req.headers.authorization || "")?.[1] || "";
      if (!await visitor(token, res)) return;
      const one = !!await shared();
      res.set("Set-Cookie", `${DASH}=${token}; Path=/automation-api; HttpOnly; Secure; SameSite=Strict; Max-Age=43200`).json({ ok: true, shared: one });
    } catch (e) { failed(res, e); }
  });

  app.use("/automation-api", async (req, res) => {
    const stop = new AbortController();
    res.on("close", () => { if (!res.writableFinished) stop.abort(); });
    try {
      if (!await visitor(cookie(req, DASH), res)) return;
      const to = new URL(`${target}/api${req.url}`), plain = ["GET", "HEAD"].includes(req.method);
      let path = ""; try { path = decodeURIComponent(to.pathname).toLowerCase().replace(/\/+$/, ""); } catch { /* refused below */ }
      if (!path.startsWith("/api/")) return res.status(404).json({ error: "Not found." });
      const ask = (login) => {
        const headers = { "accept-encoding": "identity" };
        for (const h of SEND) if (req.headers[h]) headers[h] = req.headers[h];
        if (login) headers.cookie = `${OWN}=${login}`;
        return fetch(to, { method: req.method, headers, redirect: "manual", signal: stop.signal, ...(!plain && { body: req, duplex: "half" }) });
      };
      let one = await shared();
      if (one && ["/api/login", "/api/logout", "/api/me/password"].includes(path)) return res.status(403).json({ error: "The dashboard looks after this login." });
      let r = await ask(one ? one.value : cookie(req, OWN));
      if (one && r.status === 401) { // the bot ended this login, for example after a new password
        if (own === one) own = null;
        await r.body?.cancel();
        if (!plain || !(one = await shared())) return res.status(503).json({ error: "The login to the bot was renewed. Please try again." });
        r = await ask(one.value);
      }
      res.status(r.status);
      for (const h of GIVE) if (r.headers.has(h)) res.set(h, r.headers.get(h));
      if (!one) { const set = r.headers.getSetCookie().filter((c) => c.startsWith(`${OWN}=`)); if (set.length) res.set("Set-Cookie", set); }
      if (!r.body) return res.end();
      await pipeline(Readable.fromWeb(r.body), res);
    } catch (e) { if (!stop.signal.aborted) failed(res, e); }
  });
}
