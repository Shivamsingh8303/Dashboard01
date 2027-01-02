// POST /fms/call { fn, args } -> { ok, data, error }: the FMS pages. Needs a login, and shows only the systems that this
// person may see (`numbers`, access/store.js). Phone numbers, reminders and their wording: Admin only.
import { google } from "googleapis";
import { googleAuth } from "../sheetSync.js";
import { UserError, clean } from "../correction/util.js";
import { addressOf } from "../users.js";
import { isAdmin } from "../access/rules.js";
import { createLimiter } from "../assistant/route.js";
import { createFmsStore } from "./store.js";
import { compare, departments, jobs, lateWork, period, today, toDay, toIso, weeks } from "./stats.js";

let api = null;
const sheets = () => (api ||= google.sheets({ version: "v4", auth: googleAuth() }));
const ADMIN = new Set(["people", "savePerson", "saveWording", "late", "opened"]);
export const WORDING = {
  doer: "Namaste {doer},\n{count} kaam ki Plan date nikal chuki hai:\n{jobs}\nKripya aaj poora karke sheet mein Actual date bhariye.",
  head: "Namaste {name},\n{dept} department mein {count} kaam {days} din ya usse zyada late hain:\n{jobs}\nKripya dekh lijiye.",
};

// A name as a key of the saved phone numbers. The page makes the same key (frontend/src/fms/numbers.js).
export const keyOf = (name) => clean(name).toLowerCase().replace(/[.$\0]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

export default function registerFmsRoutes(app, { user, numbers = async () => ({ all: true, not: new Set(), may: new Map() }), getSystems, getEmployees = () => [], collection, getSheets = sheets, store = createFmsStore({ getSystems, getSheets, collection }), now = Date.now }) {
  const callOk = createLimiter(90);
  const settings = async () => (await collection().findOne({ _id: "settings" })) || {};
  const listFor = async (who) => { const see = await numbers(who); return (await store.list()).filter((s) => (see.all ? !see.not.has(s.id) : see.may.has(s.id))); };
  const serviceFor = (me) => ({
    async period(start, end) {
      const t = today(now()), a = toDay(start), b = toDay(end);
      if (a == null || b == null) throw new UserError("Choose both dates.");
      if (a > b) throw new UserError("The From date is after the To date.");
      if (b > t) throw new UserError("The To date can't be after today.");
      if (b - a > 366) throw new UserError("Choose at most 366 days.");
      const list = await listFor(me);
      return { ...period(list, a, b, t), ...store.status(), ...departments(list, getEmployees()), info: list.map((s) => ({ id: s.id, name: s.name, dept: s.dept, depts: s.depts, format: s.format, pc: s.pc, hod: s.hod, owner: s.owner, url: s.url, ranking: s.ranking, sheet: s.sheet, has: s.jobs.length > 0, stages: s.stages.map(({ tab, no, name, who, how, when, planned, actual, status, counted, checklist }) => ({ tab, no, name, who, how, when, planned, actual, status, counted, checklist })), doers: s.doers.map((n) => n.replace(/@\S+/, "")), error: s.error, problem: s.problem, readAt: s.readAt ? new Date(s.readAt).toISOString() : null, check: compare(s, t) })) };
    },
    async weeks(count) { return weeks(await listFor(me), Math.min(12, Math.max(2, Math.floor(Number(count)) || 8)), today(now())); },
    async jobs(f = {}) {
      if (!["planned", "done", "onTime", "late", "pending", "overdue"].includes(f?.what)) throw new UserError("Choose which jobs to show.");
      const list = await listFor(me);
      return jobs(list, f, today(now()), departments(list, getEmployees()).people);
    },
    async read() { store.wake(true); return store.status(); },
    async status() { store.wake(false); return store.status(); },

    async people() { const s = await settings(); return { people: s.people || {}, opened: s.opened || {}, wording: { ...WORDING, ...s.wording }, today: toIso(today(now())) }; },
    async savePerson(key, p = {}) {
      const k = keyOf(key), phone = String(p?.phone ?? "").replace(/[^\d]/g, "").replace(/^0+/, ""), empId = clean(p?.empId).slice(0, 40), person = { phone: phone.length === 10 ? `91${phone}` : phone, empId };
      if (!k) throw new UserError("Choose a person.");
      if (phone && (phone.length < 10 || phone.length > 15)) throw new UserError("Write a mobile number with 10 digits.");
      await collection().updateOne({ _id: "settings" }, { $set: { [`people.${k}`]: person } }, { upsert: true });
      return { key: k, person };
    },
    async late(days) {
      const list = await listFor(me), { depts, people } = departments(list, getEmployees());
      return { depts, ...lateWork(list, today(now()), Math.min(60, Math.max(1, Math.floor(Number(days)) || 3)), people) };
    },
    async opened(key, who) {
      const k = keyOf(key), mark = { day: toIso(today(now())), by: String(who.username) };
      if (!k) throw new UserError("Choose a person.");
      await collection().updateOne({ _id: "settings" }, { $set: { [`opened.${k}`]: mark } }, { upsert: true });
      return { key: k, mark };
    },
    async saveWording(w = {}) {
      const wording = {};
      for (const k of Object.keys(WORDING)) { const v = String(w?.[k] ?? "").trim().slice(0, 1500); if (v && !v.includes("{jobs}")) throw new UserError("The message needs {jobs}: the list of late work goes there."); if (v) wording[k] = v; }
      await collection().updateOne({ _id: "settings" }, { $set: { wording } }, { upsert: true });
      return { ...WORDING, ...wording };
    },
  });
  const names = Object.keys(serviceFor(null));
  app.post("/fms/call", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const fn = req.body?.fn, args = Array.isArray(req.body?.args) ? req.body.args.slice(0, 3) : [], no = (code, error) => res.status(code).json({ ok: false, error });
    try {
      if (typeof fn !== "string" || !names.includes(fn)) return no(404, "This function does not exist.");
      if (!callOk(addressOf(req))) return no(429, "Too many requests right now. Try again in a minute.");
      const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1], who = token && await user(token);
      if (!who) return no(401, "Please log in to see the FMS pages.");
      if (ADMIN.has(fn) && !isAdmin(who)) return no(403, "Only the Admin can see phone numbers and reminders.");
      res.json({ ok: true, data: await serviceFor(who)[fn](...(fn === "opened" ? [args[0], who] : args)) });
    } catch (e) {
      console.error(`[fms] ${fn}:`, e.message);
      res.json({ ok: false, error: e instanceof UserError ? e.message : "The FMS numbers could not be loaded. Try again." });
    }
  });
  return store;
}
