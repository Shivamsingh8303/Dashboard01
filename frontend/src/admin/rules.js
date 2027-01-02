// The same rules as backend/access/rules.js, only to show the result while somebody chooses. The server decides.
export const PERMISSIONS = [["view", "View"], ["add", "Add"], ["edit", "Edit"], ["delete", "Delete"], ["export", "Export"], ["approve", "Approve"]];
export const USED = new Set(["view", "edit"]); // what the systems inside the dashboard can do today
export const SCOPES = [["all", "All scores"], ["department", "Own department"], ["own", "Only the own score"], ["none", "No scores"]];
export const STATUSES = ["Live", "Pilot", "Planned", "Inactive"];
export const slug = (name) => String(name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const isAdminRole = (name) => ["owner", "admin"].includes(slug(name));

export const rolePerms = (role, id) => (role?.own && Object.hasOwn(role.own, id) ? role.own[id] : role?.perms) || []; // what a role may do in one system

export const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
export const roleGives = (role, system, dept) => !!role?.systems?.includes(system.id) || (role?.scope === "department" && !!dept && (system.depts || []).some((d) => slug(d) === slug(dept)));
export function resultOf({ role, system, own, dept }) {
  if (isAdminRole(role?.name)) return { on: true, has: new Set(PERMISSIONS.map(([p]) => p)) };
  const on = own?.on ?? roleGives(role, system, dept), has = new Set([...rolePerms(role, system.id || system._id), ...(own?.allow || [])]);
  for (const p of own?.block || []) has.delete(p);
  return { on, has: on && has.has("view") ? has : new Set() };
}
export function inWords(e) {
  if (!e) return "role default";
  return [e.on ? "ON" : "OFF", e.allow?.length && `allowed: ${e.allow.join(", ")}`, e.block?.length && `blocked: ${e.block.join(", ")}`, e.until && `until ${e.until}`].filter(Boolean).join("; ");
}
// What was chosen, without what says nothing new.
export function tidy(own, role, system, dept) {
  if (!own) return null;
  const e = { on: own.on, allow: own.allow || [], block: own.block || [], until: own.until || null };
  return e.on === roleGives(role, system, dept) && !e.allow.length && !e.block.length && !e.until ? null : e;
}
export function strength(p) { // 0 to 4
  if (!p) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  return p.length < 8 || !/[a-z]/i.test(p) || !/\d/.test(p) ? 1 : Math.min(4, 1 + (p.length >= 12 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (kinds === 4 || p.length >= 16 ? 1 : 0));
}
export function makePassword() { // no letters that look alike
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "@#%*-_"], all = sets.join(""), pick = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  const out = [...sets.map(pick), ...Array.from({ length: 10 }, () => pick(all))];
  for (let i = out.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join("");
}
