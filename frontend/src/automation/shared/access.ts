/** What each role may see and change. An Admin may do everything. */
import type { Role } from "./api.ts";

export type Level = "no" | "see" | "change";
export type Area = "everyone" | "contacts" | "complaints" | "campaigns" | "templates" | "bots" | "workflows" | "costs" | "connections" | "activity";
export type Access = Record<Area, Level>;

export const AREAS: Record<Area, { name: string; about: string; levels: Level[] }> = {
  everyone: { name: "Chats of everyone", about: "Without this, only the chats given to them", levels: ["no", "see"] },
  contacts: { name: "Contacts", about: "Import, segments and fields need Change", levels: ["no", "see", "change"] },
  complaints: { name: "Complaints", about: "All complaints, not only their own parties'", levels: ["no", "see", "change"] },
  campaigns: { name: "Bulk campaigns", about: "Change can send to many parties at once", levels: ["no", "see", "change"] },
  templates: { name: "Templates and saved replies", about: "Everyone can use them in a chat", levels: ["no", "see", "change"] },
  bots: { name: "Chatbots", about: "Change can switch bots on and off", levels: ["no", "see", "change"] },
  workflows: { name: "Automations", about: "Change can switch workflows on and off", levels: ["no", "see", "change"] },
  costs: { name: "Billing", about: "Change can set the rates", levels: ["no", "see", "change"] },
  connections: { name: "Connections", about: "WhatsApp, Google Sheets, keys of other programs, triggers", levels: ["no", "see", "change"] },
  activity: { name: "Activity", about: "Who did what", levels: ["no", "see"] },
};

const each = (level: (levels: Level[]) => Level) => Object.fromEntries(Object.entries(AREAS).map(([area, { levels }]) => [area, level(levels)])) as Access;
export const FULL = each((levels) => levels.at(-1)!);
const NONE = each(() => "no");
export const DEFAULT_ACCESS: Record<Exclude<Role, "Admin">, Access> = {
  MIS: { ...FULL, costs: "see" },
  Sales: { ...NONE, contacts: "see", complaints: "see" },
  CRM: { ...NONE, contacts: "see", complaints: "change" },
};

export const may = (access: Access, area: Area, level: "see" | "change" = "see") => access[area] === "change" || (level === "see" && access[area] === "see");
