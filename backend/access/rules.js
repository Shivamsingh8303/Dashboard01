// Who may do what. Only rules here, no database, so every rule can be tested alone.

export const PERMISSIONS = ["view", "add", "edit", "delete", "export", "approve"];
export const SCOPES = ["all", "department", "own", "none"]; // whose scores a person may see
export const BOT = "bot"; // Marketing Automation Bot, as a system

export const roleId = (name) => String(name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// data: whose scores this role sees. perms: what this role may do in a system that is ON. own: { systemId: perms } where that differs for one system. systems: ON for everybody with this role. scope "department": ON for the systems of the person's own department.
const role = (name, data, perms, colour, icon, description, more) => ({ _id: roleId(name), name, data, perms, systems: [], colour, icon, description, builtin: true, ...more });
export const BUILTIN = [
  role("Owner", "all", PERMISSIONS, "#B26A00", "Crown", "Full access. The only role that manages Admins and Owners."),
  role("Admin", "all", PERMISSIONS, "#1A73E8", "ShieldCheck", "Manages users who are not Admins, roles, systems and access."),
  role("Developer", "all", ["view", "export"], "#5F35AE", "Code", "Assigned systems and their technical details. No Admin Panel."),
  role("Manager", "department", ["view", "export", "approve"], "#00838F", "Briefcase", "Scores, employees and systems of the own department.", { scope: "department" }),
  role("CO", "all", ["view", "edit"], "#156105", "ClipboardCheck", "Views and updates the assigned systems."),
  role("PC", "all", ["view", "export"], "#C2267E", "ListChecks", "Tracks pending work and follow-ups in the assigned systems."),
  role("Data Entry Operator", "own", ["view", "add", "edit"], "#A03C00", "Keyboard", "Adds and edits entries in the assigned systems only."),
  role("Employee", "own", ["view", "edit"], "#5F6368", "User", "Own score, pending work and assigned systems."),
  role("Others", "none", ["view"], "#80868B", "CircleHelp", "No access until a system is assigned."),
];

export const isOwner = (u) => roleId(u?.role) === "owner";
export const isAdminRole = (name) => ["owner", "admin"].includes(roleId(name)); // these two open the Admin Panel, no other role ever
export const isAdmin = (u) => isAdminRole(u?.role);
export const isActive = (u) => !!u && u.deleted !== true && !["blocked", "deleted"].includes(String(u.status ?? "").trim().toLowerCase());

// Role, status and systems. Nobody changes these for themselves; an Admin only for people who are not Admin or Owner.
export const mayChangeAccess = (actor, target) => isAdmin(actor) && actor.username !== target.username && (isOwner(actor) || !isAdmin(target));
// Name, email, mobile, password: also one's own.
export const mayChangeDetails = (actor, target) => isAdmin(actor) && (actor.username === target.username || mayChangeAccess(actor, target));
export const mayGiveRole = (actor, name) => isOwner(actor) || (isAdmin(actor) && !isAdminRole(name));

export const isOpen = (system) => !["inactive", "planned"].includes(String(system?.status ?? "").toLowerCase()); // Live and Pilot can be used

// Whose scores: { scope, dept, employee }. The person's own setting wins over the role.
export function scopeOf(user, role) {
  if (!isActive(user)) return { scope: "none" };
  if (isAdmin(user)) return { scope: "all" };
  const scope = SCOPES.includes(user.scope) ? user.scope : SCOPES.includes(role?.data) ? role.data : "none";
  if (scope === "department") return user.dept ? { scope, dept: user.dept } : { scope: "none", missing: "department" };
  if (scope === "own") return user.employee ? { scope, employee: user.employee } : { scope: "none", missing: "employee" };
  return { scope };
}
export const maySee = (see, name, dept) => see.scope === "all" || (see.scope === "department" && roleId(dept) === roleId(see.dept)) || (see.scope === "own" && String(name ?? "").trim().toLowerCase() === String(see.employee).trim().toLowerCase());

// What a role may do in one system that is ON.
export const rolePerms = (role, id) => (role?.own && Object.hasOwn(role.own, id) ? role.own[id] : role?.perms) || [];

const dayInIndia = (ms) => new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
export const isExpired = (entry, now = Date.now()) => !!entry?.until && dayInIndia(now) > entry.until; // the last day still counts

// What this person may do in one system. entry = their own setting: { on, allow, block, until }; a block always wins.
export function permissionsOf({ user, role, system, entry, now = Date.now() }) {
  if (!isActive(user)) return [];
  if (isAdmin(user)) return [...PERMISSIONS];
  if (!isOpen(system) || isExpired(entry, now)) return [];
  const old = user.canWork === true && system?.kind !== "app"; // the older "Can work in systems" switch: every sheet
  const own = role?.scope === "department" && !!user.dept && (system?.depts || []).some((d) => roleId(d) === roleId(user.dept));
  if (!(entry?.on ?? (old || own || !!role?.systems?.includes(system?._id)))) return [];
  const has = new Set([...rolePerms(role, system?._id), ...(old ? ["view", "edit"] : []), ...(entry?.allow || [])]);
  for (const p of entry?.block || []) has.delete(p);
  return has.has("view") ? PERMISSIONS.filter((p) => has.has(p)) : []; // without View nothing else can be used
}
