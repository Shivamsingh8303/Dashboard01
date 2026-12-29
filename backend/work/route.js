// POST /work/call { fn, args } -> { ok, data, error }: work in a Checklist or FMS from the dashboard.
// Needs a login, and the Admin must have allowed this person (User Management), because it changes the real sheets.
import { googleApi } from "../correction/sheet.js";
import { UserError } from "../correction/util.js";
import { createLimiter } from "../assistant/route.js";
import { createWork } from "./service.js";

export const mayWork = (u) => String(u?.role).toLowerCase() === "admin" || u?.canWork === true;

export default function registerWorkRoutes(app, { store, getSystems, log, account, getApi = googleApi() }) {
  const service = createWork({ getApi, getSystems, log, account }), callOk = createLimiter(60);
  app.post("/work/call", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const fn = req.body?.fn, args = Array.isArray(req.body?.args) ? req.body.args.slice(0, 7) : [], no = (code, error) => res.status(code).json({ ok: false, error });
    try {
      const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1], user = token && await store.user(token);
      if (!user) return no(401, "Please log in to work in a system.");
      if (!mayWork(user)) return no(403, "You are not allowed to work in systems yet. Ask the Admin to switch it on for you in User Management.");
      if (!callOk(user.username)) return no(429, "Too many requests right now. Try again in a minute.");
      if (typeof fn !== "string" || !Object.hasOwn(service, fn)) return no(404, "This function does not exist.");
      res.json({ ok: true, data: await service[fn](user, ...args) });
    } catch (e) {
      const known = e instanceof UserError;
      console.error(`[work] ${fn}:`, e.detail || e.message);
      res.json({ ok: false, error: known ? e.message : "Something went wrong. Try again.", ...(known && e.fields) });
    }
  });
}
