// POST /correction/call { fn, args } -> { ok, data, error }, the same answer the old Apps Script gave.
// Only for people who are logged in, because it can change the task sheet.
import { config } from "./config.js";
import { googleApi } from "./sheet.js";
import { createService } from "./service.js";
import { UserError } from "./util.js";
import { createLimiter } from "../assistant/route.js";

export default function registerCorrectionRoutes(app, store, getApi = googleApi()) {
  const service = createService({ getApi, store }), callOk = createLimiter(config.callsPerMinute);

  app.post("/correction/call", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const fn = req.body?.fn, args = Array.isArray(req.body?.args) ? req.body.args.slice(0, 5) : [];
    try {
      const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1], user = token && await store.user(token);
      if (!user) return res.status(401).json({ ok: false, data: null, error: "Please log in to use this page." });
      if (!callOk(user.username)) return res.status(429).json({ ok: false, data: null, error: "Too many requests right now. Try again in a minute." });
      if (typeof fn !== "string" || !Object.hasOwn(service, fn)) return res.status(404).json({ ok: false, data: null, error: "This function does not exist." });
      res.json({ ok: true, data: await service[fn](user, ...args), error: "" });
    } catch (e) {
      const known = e instanceof UserError;
      console.error(`[correction] ${fn}:`, e.detail || e.message);
      res.json({ ok: false, data: known && e.fields ? { fields: e.fields } : null, error: known ? e.message : "Something went wrong. Try again. If it happens again, tell the person who manages this app." });
    }
  });

  // The key in the link is long and random. Only pictures and PDFs open in the browser; the rest is downloaded.
  app.get("/correction/file/:key/:name?", async (req, res) => {
    try {
      const f = /^[a-f0-9]{48}$/.test(req.params.key) ? await store.openFile(req.params.key) : null;
      if (!f) return res.status(404).type("text").send("This file was not found.");
      res.set({ "Content-Type": f.type, "Content-Length": String(f.size), "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
        "Content-Disposition": `${/^(image\/|application\/pdf)/.test(f.type) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}` });
      f.stream.on("error", () => res.destroy()).pipe(res);
    } catch (e) { console.error("[correction] file:", e.message); if (!res.headersSent) res.status(500).type("text").send("The file could not be opened."); }
  });
}
