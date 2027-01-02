// Roles, systems, each person's access and the Activity Log in MongoDB. Everything is read at every request, so a change works at once.
import { BOT, BUILTIN, PERMISSIONS, isAdmin, isExpired, mayChangeAccess, permissionsOf, roleId } from "./rules.js";

export const refuse = (message, status = 403) => Object.assign(new Error(message), { status });
const text = (v) => (typeof v === "string" ? v.trim() : "");

export function createAccess(getDb, usersCol = "users", now = Date.now) {
  const col = (name) => { const d = getDb(); if (!d) throw new Error("The database is not connected yet"); return d.collection(name); };
  const keyOf = (username, system) => `${username}|${system}`;
  let last = Promise.resolve();

  const self = {
    // One change after the other, so two people cannot remove the last two Owners at the same moment.
    oneByOne(work) { const run = last.then(work, work); last = run.catch(() => {}); return run; },

    // The Activity Log: only ever added to. No part of this server changes or deletes an entry.
    async record(by, action, target, changes = []) {
      await col("activityLogs").insertOne({ at: new Date(now()), by, action, target, changes: changes.map((c) => (/pass/i.test(c.field) ? { field: c.field, from: "", to: "changed" } : c)) });
    },
    async activity(limit = 50) { return (await col("activityLogs").find({}).sort({ at: -1 }).limit(Math.min(200, Math.max(1, Math.floor(Number(limit)) || 50))).toArray()).map(({ _id, ...x }) => x); },

    async role(name) { const id = roleId(name); return await col("roles").findOne({ _id: id }) || BUILTIN.find((r) => r._id === id) || null; },
    async roles() { const saved = await col("roles").find({}).toArray(), ids = new Set(saved.map((r) => r._id)); return [...BUILTIN.filter((r) => !ids.has(r._id)), ...saved]; },
    async systems() { return col("systems").find({}).toArray(); },

    async permissions(user, id) {
      if (!user || !text(id)) return [];
      if (isAdmin(user)) return permissionsOf({ user });
      const [role, system, entry] = await Promise.all([self.role(user.role), col("systems").findOne({ _id: id }), col("userSystemAccess").findOne({ _id: keyOf(user.username, id) })]);
      return permissionsOf({ user, role, system: system || { _id: id }, entry, now: now() });
    },
    may: async (user, id, permission) => (await self.permissions(user, id)).includes(permission),
    // Every system this person may open: [{ id, name, permissions }]
    async list(user) {
      const [role, systems, entries] = await Promise.all([self.role(user.role), self.systems(), col("userSystemAccess").find({ username: user.username }).toArray()]);
      const mine = new Map(entries.map((e) => [e.system, e]));
      return systems.map((system) => ({ id: system._id, name: system.name, permissions: permissionsOf({ user, role, system, entry: mine.get(system._id), now: now() }) })).filter((s) => s.permissions.length);
    },

    async find(username) { const u = text(username) && await col(usersCol).findOne({ username: text(username) }); return u && u.deleted !== true ? u : null; },
    // For the access screen: every system with the person's own setting and the result.
    async of(username) {
      const user = await self.find(username);
      if (!user) throw refuse("User not found.", 404);
      const [role, systems, entries] = await Promise.all([self.role(user.role), self.systems(), col("userSystemAccess").find({ username: user.username }).toArray()]);
      const mine = new Map(entries.map((e) => [e.system, e]));
      return systems.map((system) => {
        const e = mine.get(system._id);
        return { id: system._id, name: system.name, depts: system.depts || [], status: system.status, own: e ? { on: e.on, allow: e.allow, block: e.block, until: e.until } : null, expired: isExpired(e, now()), permissions: permissionsOf({ user, role, system, entry: e, now: now() }) };
      });
    },

    // changes: [{ system, on, allow, block, until }] or [{ system, reset: true }]. All of them or none.
    save: (actor, username, changes) => self.oneByOne(async () => {
      const user = await self.find(username);
      if (!user) throw refuse("User not found.", 404);
      if (!mayChangeAccess(actor, user)) throw refuse(actor.username === user.username ? "You cannot change your own access." : "Only the Owner can change the access of an Admin or an Owner.");
      if (!Array.isArray(changes) || !changes.length || changes.length > 500) throw refuse("Nothing to save.", 400);
      const known = new Map((await self.systems()).map((s) => [s._id, s])), todo = [], notes = [];
      for (const c of changes) {
        const id = text(c?.system), until = text(c?.until), pick = (list) => PERMISSIONS.filter((p) => Array.isArray(list) && list.includes(p));
        if (!known.has(id)) throw refuse("This system does not exist.", 400);
        if (c.reset !== true && typeof c.on !== "boolean") throw refuse("Choose ON or OFF for the system.", 400);
        if (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || Number.isNaN(Date.parse(until)))) throw refuse("The last day of the access is not a date.", 400);
        const block = pick(c.block), entry = c.reset === true ? null : { username: user.username, system: id, on: c.on, allow: pick(c.allow).filter((p) => !block.includes(p)), block, until: until || null };
        const before = await col("userSystemAccess").findOne({ _id: keyOf(user.username, id) });
        if (inWords(before) === inWords(entry)) continue;
        todo.push([id, entry]); notes.push({ field: known.get(id).name, from: inWords(before), to: inWords(entry) });
      }
      for (const [id, entry] of todo) {
        const _id = keyOf(user.username, id);
        if (entry) await col("userSystemAccess").updateOne({ _id }, { $set: { ...entry, by: actor.username, at: new Date(now()) } }, { upsert: true });
        else await col("userSystemAccess").deleteOne({ _id });
      }
      if (todo.length) await self.record(actor.username, "access changed", user.username, notes);
      return { changed: todo.length };
    }),

    // The systems of the System Details sheet, and the bot. What was changed here later stays as it is.
    async addSystems(list) {
      const rows = new Map([[BOT, { name: "Marketing Automation Bot", kind: "app", depts: [], owner: "", link: "" }]]);
      for (const s of list) {
        const id = s.id || `name-${roleId(s.name)}`, one = rows.get(id);
        if (!one) rows.set(id, { name: s.name, kind: "sheet", depts: [...(s.depts || [])], owner: s.owner || "", link: s.fileUrl || "" });
        else { // two systems in one spreadsheet can only be opened together
          if (!one.name.split(" + ").includes(s.name)) one.name += ` + ${s.name}`;
          for (const d of s.depts || []) if (!one.depts.includes(d)) one.depts.push(d);
        }
      }
      let added = 0;
      for (const [_id, s] of rows) added += (await col("systems").updateOne({ _id }, { $setOnInsert: { ...s, status: "Live", createdAt: new Date(now()) } }, { upsert: true })).upsertedCount || 0;
      return added;
    },
    // Safe to run at every start.
    async prepare() {
      for (const { _id, ...r } of BUILTIN) await col("roles").updateOne({ _id }, { $setOnInsert: r }, { upsert: true });
      await Promise.all([col("userSystemAccess").createIndex({ username: 1 }), col("activityLogs").createIndex({ at: -1 })]);
    },
  };
  return self;
}

// One setting as words for the Activity Log.
export function inWords(e) {
  if (!e) return "role default";
  return [e.on ? "ON" : "OFF", e.allow?.length && `allowed: ${e.allow.join(", ")}`, e.block?.length && `blocked: ${e.block.join(", ")}`, e.until && `until ${e.until}`].filter(Boolean).join("; ");
}
