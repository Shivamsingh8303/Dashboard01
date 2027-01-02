// Roles, systems, each person's access and the Activity Log in MongoDB. Everything is read at every request, so a change works at once.
import { BOT, BUILTIN, PERMISSIONS, SCOPES, isAdmin, isAdminRole, isExpired, isOpen, mayChangeAccess, permissionsOf, roleId, rolePerms, scopeOf } from "./rules.js";

export const refuse = (message, status = 403) => Object.assign(new Error(message), { status });
const text = (v) => (typeof v === "string" ? v.trim() : "");
const sheetId = (link) => /\/spreadsheets\/d\/([\w-]{20,})/.exec(link || "")?.[1] || "";
const list = (v) => (Array.isArray(v) ? v.join(", ") : String(v ?? "")) || "–";
const changesOf = (before, after, keys) => keys.filter((k) => list(before?.[k]) !== list(after[k])).map((k) => ({ field: k, from: before ? list(before[k]) : "", to: list(after[k]) }));
export const STATUSES = ["Live", "Pilot", "Planned", "Inactive"];
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
    // { q, before, limit }: newest first; `before` is the time of the last entry already shown.
    async activity({ q, before, limit } = {}) {
      const max = Math.min(200, Math.max(1, Math.floor(Number(limit)) || 50)), find = new RegExp(escape(text(q).slice(0, 100)), "i"), at = new Date(before || NaN), filter = {};
      if (!Number.isNaN(at.getTime())) filter.at = { $lt: at };
      if (text(q)) filter.$or = ["by", "action", "target", "changes.field", "changes.from", "changes.to"].map((k) => ({ [k]: find }));
      const rows = await col("activityLogs").find(filter).sort({ at: -1 }).limit(max + 1).toArray();
      return { entries: rows.slice(0, max).map(({ _id, ...x }) => ({ id: String(_id ?? ""), ...x })), more: rows.length > max };
    },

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

    // Whose scores this person may see.
    async see(user) { return scopeOf(user, await self.role(user.role)); },
    // The systems whose numbers this person may see: a Set of ids with their permissions, or every system except `not`.
    // Who sees all scores sees the numbers of all systems too, unless a system was switched OFF for them.
    async numbers(user) {
      if (isAdmin(user)) return { all: true, not: new Set(), may: new Map() };
      const [see, mine, entries] = await Promise.all([self.see(user), self.list(user), col("userSystemAccess").find({ username: user.username }).toArray()]);
      const may = new Map(mine.map((s) => [s.id, s.permissions]));
      return { all: see.scope === "all", not: new Set(entries.map((e) => e.system).filter((id) => !may.has(id))), may };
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
      const saved = new Map((await self.systems()).map((s) => [s._id, s])), plain = (v) => JSON.stringify(v ?? "");
      let added = 0;
      for (const [_id, s] of rows) {
        const old = saved.get(_id);
        if (!old) { added += (await col("systems").updateOne({ _id }, { $setOnInsert: { ...s, status: "Live", createdAt: new Date(now()) } }, { upsert: true })).upsertedCount || 0; continue; }
        const fresh = old.manual ? [] : Object.keys(s).filter((k) => !old.edited?.includes(k) && plain(old[k]) !== plain(s[k]));
        if (fresh.length) await col("systems").updateOne({ _id }, { $set: Object.fromEntries(fresh.map((k) => [k, s[k]])) });
      }
      return added;
    },
    // The systems that can be used: the sheet's, with what was changed in Systems Master, and those added there.
    async catalog(sheet) {
      const saved = new Map((await self.systems()).map((s) => [s._id, s])), idOf = (s) => s.id || `name-${roleId(s.name)}`, times = {};
      for (const s of sheet) times[idOf(s)] = (times[idOf(s)] || 0) + 1;
      const out = [];
      for (const s of sheet) {
        const key = idOf(s), own = saved.get(key), is = (k) => times[key] === 1 && own?.edited?.includes(k);
        if (own && !isOpen(own)) continue;
        out.push({ ...s, key, status: own?.status || "Live", ...(is("name") && { name: own.name }), ...(is("owner") && { owner: own.owner }), ...(is("depts") && { depts: own.depts, department: own.depts.join(" + ") }) });
      }
      for (const s of saved.values()) if (s.manual && isOpen(s) && !times[s._id]) out.push({ key: s._id, status: s.status, id: sheetId(s.link) || null, name: s.name, depts: s.depts, department: s.depts.join(" + "), fileUrl: s.link, dashboardUrl: "", owner: s.owner, format: s.format || "Other", ranking: "", pc: "", hod: "" });
      return out;
    },
    saveSystem: (actor, b) => self.oneByOne(async () => {
      const all = await self.systems(), old = text(b?.id) ? all.find((s) => s._id === text(b.id)) : null;
      if (text(b?.id) && !old) throw refuse("This system does not exist.", 404);
      const s = { name: text(b.name).slice(0, 120), step: text(b.step).slice(0, 120), depts: [...new Set((Array.isArray(b.depts) ? b.depts : []).map(text).filter(Boolean))].slice(0, 30), owner: text(b.owner).slice(0, 120), link: text(b.link).slice(0, 1000), icon: text(b.icon).slice(0, 40), format: text(b.format).slice(0, 40), rollout: text(b.rollout), status: text(b.status) };
      if (!s.name) throw refuse("Write the name of the system.", 400);
      if (!STATUSES.includes(s.status)) throw refuse("Choose a status.", 400);
      if (s.link && !/^https:\/\/[^\s]+$/i.test(s.link)) throw refuse("The link must start with https://", 400);
      if (s.rollout && (!/^\d{4}-\d\d-\d\d$/.test(s.rollout) || Number.isNaN(Date.parse(s.rollout)))) throw refuse("The rollout date is not a date.", 400);
      if (all.some((x) => x !== old && roleId(x.name) === roleId(s.name) && x.name.toLowerCase() === s.name.toLowerCase())) throw refuse("A system with this name already exists.", 400);
      const sheet = old && !old.manual;
      if (sheet && s.link !== (old.link || "")) throw refuse("The link of this system comes from the System Details sheet. Change it there.", 400);
      if (old?._id === BOT && s.name !== old.name) throw refuse("The name of this system cannot be changed.", 400);
      const id = sheet ? old._id : sheetId(s.link) || (old && !sheetId(old.link) ? old._id : `own-${roleId(s.name) || now().toString(36)}`);
      if (id !== old?._id && all.some((x) => x._id === id)) throw refuse("This Google Sheet already belongs to another system.", 400);
      const keys = ["name", "step", "depts", "owner", "link", "icon", "format", "rollout", "status"], notes = changesOf(old, s, keys);
      if (!notes.length) return { id };
      if (!old) await col("systems").insertOne({ _id: id, kind: "sheet", manual: true, ...s, createdAt: new Date(now()) });
      else if (id === old._id) await col("systems").updateOne({ _id: id }, { $set: { ...s, ...(sheet && { edited: [...new Set([...(old.edited || []), ...notes.map((n) => n.field)])] }) } });
      else { // another sheet: the access that was given moves with the system
        const { _id, ...rest } = old;
        await col("systems").insertOne({ ...rest, ...s, _id: id });
        for (const e of await col("userSystemAccess").find({ system: old._id }).toArray()) { const { _id: was, ...x } = e; await col("userSystemAccess").updateOne({ _id: keyOf(e.username, id) }, { $set: { ...x, system: id } }, { upsert: true }); await col("userSystemAccess").deleteOne({ _id: was }); }
        for (const r of await col("roles").find({}).toArray()) {
          const { [old._id]: perms, ...own } = r.own || {};
          if (r.systems?.includes(old._id) || perms) await col("roles").updateOne({ _id: r._id }, { $set: { systems: (r.systems || []).map((x) => (x === old._id ? id : x)), own: perms ? { ...own, [id]: perms } : own } });
        }
        await col("systems").deleteOne({ _id: old._id });
      }
      await self.record(actor.username, old ? "system changed" : "system added", s.name, notes);
      return { id };
    }),

    saveRole: (actor, b) => self.oneByOne(async () => {
      const all = await self.roles(), old = text(b?.id) ? all.find((r) => r._id === text(b.id)) : null, name = text(b?.name).slice(0, 40), id = roleId(name);
      if (text(b?.id) && !old) throw refuse("This role does not exist.", 404);
      if (old && isAdminRole(old._id)) throw refuse("The roles Owner and Admin cannot be changed.");
      if (!id) throw refuse("Write a name with English letters or numbers.", 400);
      if (isAdminRole(name)) throw refuse("No other role can be called Owner or Admin.");
      if (old?.builtin && name !== old.name) throw refuse("The name of a built-in role cannot be changed.", 400);
      if (all.some((r) => r !== old && r._id === id)) throw refuse("A role with this name already exists.", 400);
      if (!SCOPES.includes(b.data)) throw refuse("Choose whose scores this role sees.", 400);
      const known = new Map((await self.systems()).map((s) => [s._id, s.name])), names = (ids) => (ids || []).map((x) => known.get(x) || x);
      const r = { name, colour: /^#[0-9a-f]{6}$/i.test(b.colour) ? b.colour : "#5F6368", icon: text(b.icon).slice(0, 40) || "User", description: text(b.description).slice(0, 200), data: b.data, perms: PERMISSIONS.filter((p) => Array.isArray(b.perms) && b.perms.includes(p)), systems: [...new Set((Array.isArray(b.systems) ? b.systems : []).filter((x) => known.has(x)))] };
      const notes = changesOf(old && { ...old, systems: names(old.systems) }, { ...r, systems: names(r.systems) }, ["name", "colour", "icon", "description", "data", "perms", "systems"]);
      if (!notes.length) return { id };
      if (old && id === old._id) await col("roles").updateOne({ _id: id }, { $set: { ...r, builtin: !!old.builtin } }, { upsert: true });
      else {
        await col("roles").insertOne({ _id: id, ...r, ...(old?.own && { own: old.own }), builtin: false });
        if (old) { await col(usersCol).updateMany({ role: old.name }, { $set: { role: name } }); await col("roles").deleteOne({ _id: old._id }); }
      }
      await self.record(actor.username, old ? "role changed" : "role added", name, notes);
      return { id };
    }),
    // What one role may do in single systems. changes: [{ system, on, perms }]. All of them or none.
    saveRoleAccess: (actor, b) => self.oneByOne(async () => {
      const r = (await self.roles()).find((x) => x._id === text(b?.id)), changes = b?.changes;
      if (!r) throw refuse("This role does not exist.", 404);
      if (isAdminRole(r._id)) throw refuse("The roles Owner and Admin cannot be changed.");
      if (!Array.isArray(changes) || !changes.length || changes.length > 500) throw refuse("Nothing to save.", 400);
      const known = new Map((await self.systems()).map((s) => [s._id, s.name])), on = new Set(r.systems || []), own = { ...r.own }, notes = [];
      const words = (id) => (on.has(id) ? `ON: ${rolePerms({ ...r, own }, id).join(", ")}` : "OFF"), same = (a, c) => PERMISSIONS.every((p) => a.includes(p) === c.includes(p));
      for (const c of changes) {
        const id = text(c?.system);
        if (!known.has(id)) throw refuse("This system does not exist.", 400);
        if (typeof c.on !== "boolean") throw refuse("Choose ON or OFF for the system.", 400);
        const perms = PERMISSIONS.filter((p) => Array.isArray(c.perms) && c.perms.includes(p)), from = words(id);
        if (c.on && !perms.includes("view")) throw refuse("A system that is ON needs at least View.", 400);
        if (c.on) { on.add(id); if (same(perms, r.perms || [])) delete own[id]; else own[id] = perms; } else { on.delete(id); delete own[id]; }
        if (words(id) !== from) notes.push({ field: known.get(id), from, to: words(id) });
      }
      if (notes.length) {
        const { _id, ...rest } = r;
        await col("roles").updateOne({ _id }, { $set: { ...rest, systems: [...on], own } }, { upsert: true });
        await self.record(actor.username, "role access changed", r.name, notes);
      }
      return { changed: notes.length };
    }),
    deleteRole: (actor, id) => self.oneByOne(async () => {
      const r = (await self.roles()).find((x) => x._id === text(id));
      if (!r) throw refuse("This role does not exist.", 404);
      if (r.builtin) throw refuse("A built-in role cannot be deleted.", 400);
      const users = (await col(usersCol).find({}).toArray()).filter((u) => u.deleted !== true && roleId(u.role) === r._id);
      if (users.length) throw refuse(`${users.length} ${users.length === 1 ? "user has" : "users have"} this role. Give them another role first.`, 400);
      await col("roles").deleteOne({ _id: r._id });
      await self.record(actor.username, "role deleted", r.name, []);
    }),

    // How many systems each of these people may open: username -> number
    async counts(users) {
      const [roles, systems, entries] = await Promise.all([self.roles(), self.systems(), col("userSystemAccess").find({}).toArray()]), mine = new Map(entries.map((e) => [e._id, e])), byId = new Map(roles.map((r) => [r._id, r]));
      return new Map(users.map((u) => [u.username, systems.filter((s) => isOpen(s) && permissionsOf({ user: u, role: byId.get(roleId(u.role)), system: s, entry: mine.get(keyOf(u.username, s._id)), now: now() }).length).length]));
    },
    async overview() {
      const [all, roles, systems, log] = await Promise.all([col(usersCol).find({}).toArray(), self.roles(), self.systems(), self.activity({ limit: 8 })]), users = all.filter((u) => u.deleted !== true), blocked = users.filter((u) => /^blocked$/i.test(u.status)).length;
      return { users: users.length, active: users.length - blocked, blocked, roles: roles.length, live: systems.filter((s) => s.status === "Live").length, recent: log.entries };
    },

    // Safe to run at every start.
    async prepare() {
      for (const { _id, ...r } of BUILTIN) await col("roles").updateOne({ _id }, { $setOnInsert: r }, { upsert: true });
      for (const r of await col("roles").find({}).toArray()) if (!SCOPES.includes(r.data)) await col("roles").updateOne({ _id: r._id }, { $set: { data: BUILTIN.find((x) => x._id === r._id)?.data || "none" } });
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
