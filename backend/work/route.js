// POST /work/call { fn, args } -> { ok, data, error }: work in a Checklist or FMS from the dashboard.
// Needs a login and the permission for exactly this system (access/rules.js), because it changes the real sheets.
import { googleApi } from "../correction/sheet.js";
import { UserError } from "../correction/util.js";
import { createLimiter } from "../assistant/route.js";
import { isAdmin } from "../access/rules.js";
import { createWork } from "./service.js";

// What each function needs in the system it is called for. One that is missing here is refused.
const NEEDS = { openSystem: "view", listRows: "view", saveRow: "edit", saveStep: "edit" };

export default function registerWorkRoutes(app, { store, access, getSystems, log, account, getApi = googleApi() }) {
  const service = createWork({ getApi, getSystems, log, account }), callOk = createLimiter(60);
  app.post("/work/call", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const fn = req.body?.fn, args = Array.isArray(req.body?.args) ? req.body.args.slice(0, 7) : [], no = (code, error) => res.status(code).json({ ok: false, error });
    try {
      const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1], user = token && await store.user(token);
      if (!user) return no(401, "Please log in to work in a system.");
      if (!callOk(user.username)) return no(429, "Too many requests right now. Try again in a minute.");
      if (typeof fn !== "string" || !Object.hasOwn(service, fn)) return no(404, "This function does not exist.");
      const allowed = fn === "shareAddress" ? user.canWork || isAdmin(user) || (await access.list(user)).length > 0 : typeof args[0] === "string" && !!NEEDS[fn] && await access.may(user, args[0], NEEDS[fn]);
      if (!allowed) return no(403, NEEDS[fn] === "edit" && await access.may(user, args[0], "view") ? "You may look at this system, but not change it. Ask the Admin." : "You are not allowed to open this system. Ask the Admin to switch it on for you.");
      res.json({ ok: true, data: await service[fn](user, ...args) });
    } catch (e) {
      const known = e instanceof UserError;
      console.error(`[work] ${fn}:`, e.detail || e.message);
      res.json({ ok: false, error: known ? e.message : "Something went wrong. Try again.", ...(known && e.fields) });
    }
  });
}
