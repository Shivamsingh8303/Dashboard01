/** Marketing: one series of messages to the parties that allowed it. Used by the server and the web app. */
import { ENGAGEMENT } from "./flow.ts";
import type { Category, TemplateContent, TemplateStatus } from "./template.ts";

/** "none": parties whose group nobody has filled in. */
export const GROUPS = ["A", "B", "C", "D", "none"] as const;
export type GroupKey = (typeof GROUPS)[number];
export const groupName = (g: GroupKey) => (g === "none" ? "No group" : `Group ${g}`);
/** `updated`: drafts that became what the file says. `kept`: they were the same, or Meta has them already. */
export type MessagesAdded = { added: number; updated: number; kept: number };
/** `order`: template IDs, the first message first. */
export type Group = { about: string; order: string[] };
export type Groups = Record<GroupKey, Group>;
export const emptyGroups = (): Groups => ({ A: { about: "", order: [] }, B: { about: "", order: [] }, C: { about: "", order: [] }, D: { about: "", order: [] }, none: { about: "", order: [] } });

/** What a message says in place of the name when nobody has written one down. */
export const NO_NAME = "Sir/Madam";
/** A party gets at most one message in this many days. */
export const GAP_DAYS = 6;
/** After this many failures one after the other, a party is left out until someone has looked at it. */
export const MAX_FAILS = 3;
export const PER_DAY_LIMIT = 5000;

/** The numbers at the top of the page. Each shows its own parties in the list. */
export const VIEWS = {
  all: "All parties", allowed: "Permission", reached: "Got a message", answered: "Answered", Hot: "Hot", Stop: "Stop", problem: "Problems",
} as const;
export type View = keyof typeof VIEWS;

export type MarketingMessage = { id: string; name: string; status: TemplateStatus; reason: string | null; category: Category; content: TemplateContent; fileId: string | null; /** How many parties have got it. */ parties: number };
export type MarketingHome = {
  active: boolean; days: number[]; at: string; perDay: number; nextAt: string | null;
  /** Null when nothing goes out at this moment. */
  running: { done: number } | null;
  last: { at: string; sent: number; failed: number } | null; problem: string | null;
  /** `due`: how many parties could get a message right now. */
  counts: Record<View, number>; due: number; sent: { sent: number; delivered: number; read: number };
  groups: Record<GroupKey, Group & { parties: number }>; messages: MarketingMessage[];
  whatsapp: { connected: boolean; /** What Meta said when it last refused the connection. */ broken: string | null; /** Why no answers come in. */ silent: string | null };
  /** What must be done before it can be switched on. */
  todo: string[];
};
export type MarketingParty = {
  id: string; name: string; phone: string | null; greeting: string; ok: boolean; group: GroupKey; engagement: string | null; optedOut: boolean;
  sent: number; lastAt: string | null; answer: string; answeredAt: string | null; problem: string | null;
};
export type MarketingParties = { items: MarketingParty[]; more: boolean; total: number };
export type PartyChange = { ok?: boolean; group?: GroupKey; engagement?: "Hot" | "Warm" | "Cold" | ""; greeting?: string };

/* The file: a sheet "Parties", a sheet "Messages", or one of them. */

export type PartyRow = { row: number; phone: string; name?: string; greeting?: string; ok?: boolean; group?: GroupKey; status?: string };
/** `places`: which message of each group it is. */
export type MessageRow = { name: string; text: string; buttons: string[]; footer: string; places: Partial<Record<GroupKey, number>> };
export type MarketingFile = { parties: PartyRow[]; messages: MessageRow[]; about: Partial<Record<GroupKey, string>>; perDay: number | null };

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const PARTY_COLUMNS: Record<"phone" | "name" | "greeting" | "ok" | "group" | "status", string[]> = {
  phone: ["mobile", "mobile number", "mobile no", "whatsapp number", "phone", "phone number", "number", "whatsapp no"], name: ["party name", "party", "name", "customer name", "customer"],
  greeting: ["greeting name", "contact person"], ok: ["whatsapp permission", "permission"], group: ["customer group", "group"], status: ["status", "engagement"],
};
const YES = ["yes", "y", "true", "1", "haan", "ha"], NO = ["no", "n", "false", "0", "nahi"];
const GROUP_COLUMN = /^(?:group\s+([a-d])|(no)\s+group)\s*(?::\s*(.*))?$/is;

/** Reads the sheets of the file, wherever their columns stand. Throws a sentence for the person when nothing in it can be used. */
export function readMarketing(sheets: string[][][]): MarketingFile {
  const file: MarketingFile = { parties: [], messages: [], about: {}, perDay: null };
  for (const [headings = [], ...rows] of sheets) {
    const at = (names: string[]) => names.map((n) => headings.findIndex((h) => plain(h) === n)).find((i) => i >= 0) ?? -1;
    if (at(["message"]) >= 0) readMessages(headings, rows, at, file);
    else if (at(PARTY_COLUMNS.phone) >= 0) file.parties.push(...readParties(rows, at));
  }
  if (!file.parties.length && !file.messages.length) throw new Error('This file has neither parties nor messages. The sheet with the parties needs a heading "Mobile", the one with the messages a heading "Message".');
  return file;
}

type At = (names: string[]) => number;

function readParties(rows: string[][], at: At): PartyRow[] {
  const columns = Object.fromEntries(Object.entries(PARTY_COLUMNS).map(([key, names]) => [key, at(names)])) as Record<keyof typeof PARTY_COLUMNS, number>;
  return rows.flatMap((cells, i): PartyRow[] => {
    const cell = (key: keyof typeof PARTY_COLUMNS) => cells[columns[key]]?.trim() ?? "";
    const row: PartyRow = { row: i + 2, phone: cell("phone") };
    if (!row.phone && !cell("name")) return [];
    if (cell("name")) row.name = cell("name").slice(0, 200);
    if (cell("greeting")) row.greeting = cell("greeting").slice(0, 60);
    const ok = plain(cell("ok"));
    if (YES.includes(ok)) row.ok = true; else if (NO.includes(ok)) row.ok = false;
    const group = plain(cell("group")).replace(/^group /, "").toUpperCase();
    if (group && (GROUPS as readonly string[]).includes(group)) row.group = group as GroupKey;
    const status = ENGAGEMENT.find((e) => e.toLowerCase() === plain(cell("status")));
    if (status) row.status = status;
    return [row];
  });
}

function readMessages(headings: string[], rows: string[][], at: At, file: MarketingFile) {
  const [text, name, buttons, footer, perDay] = [["message"], ["name at whatsapp", "template", "template name"], ["buttons"], ["small text below", "footer"], ["parties per day"]].map(at) as [number, number, number, number, number];
  const groups = headings.flatMap((h, i) => {
    const found = GROUP_COLUMN.exec(h.trim());
    if (!found) return [];
    const key = (found[1]?.toUpperCase() ?? "none") as GroupKey;
    if (found[3]?.trim()) file.about[key] = found[3].trim().slice(0, 300);
    return [{ key, i }];
  });
  rows.forEach((cells, i) => {
    const words = cells[text]?.trim();
    if (!words) return;
    const places = Object.fromEntries(groups.flatMap(({ key, i: c }) => { const n = Number(cells[c]); return n > 0 ? [[key, n]] : []; }));
    file.messages.push({
      name: templateName(cells[name]?.trim() || `message_${i + 1}`), text: words, buttons: (cells[buttons] ?? "").split(/[\n|]/).map((b) => b.trim()).filter(Boolean), footer: cells[footer]?.trim() ?? "",
      // Without any group columns, everyone gets the messages in the order of the file.
      places: groups.length ? places : Object.fromEntries(GROUPS.map((g) => [g, i + 1])),
    });
    file.perDay ??= Number(cells[perDay]) > 0 ? Math.min(PER_DAY_LIMIT, Math.round(Number(cells[perDay]))) : null;
  });
}

/** WhatsApp takes small letters, numbers and _ only. */
const templateName = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 100);
