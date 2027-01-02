/** Contact fields, segments and phone numbers. Used by the server and the web app. */
import { ENGAGEMENT } from "./flow.ts";

export type FieldKind = "text" | "number" | "date" | "choice";
/** A field that the company added itself. `key` is what bots use as {{key}}. */
export type FieldDef = { key: string; label: string; kind: FieldKind; choices: string[] };

/** The fields every contact has and that people can fill in. */
export const OWN_FIELDS: FieldDef[] = [
  { key: "name", label: "Name", kind: "text", choices: [] },
  { key: "city", label: "City", kind: "text", choices: [] },
  { key: "salesAgent", label: "Sales agent", kind: "text", choices: [] },
  { key: "engagement", label: "Engagement", kind: "choice", choices: [...ENGAGEMENT] },
];

export type RuleOp = "is" | "isNot" | "has" | "empty" | "filled" | "atLeast" | "atMost" | "within" | "notWithin" | "before";
export type Rule = { field: string; op: RuleOp; value: string };
/** What the checks of a workflow need to know about a segment. */
export type SegmentName = { id: string; name: string };
/** A segment: the contacts that fit all its rules, or any of them. */
export type Filter = { match: "all" | "any"; rules: Rule[] };

type RuleKind = FieldKind | "tag" | "time";
export type RuleField = { key: string; label: string; kind: RuleKind; choices: string[] };

export const ruleFields = (custom: FieldDef[], tags: string[]): RuleField[] => [
  ...OWN_FIELDS,
  { key: "tags", label: "Tag", kind: "tag", choices: tags },
  { key: "lastInboundAt", label: "Last wrote to us", kind: "time", choices: [] },
  { key: "createdAt", label: "Added here", kind: "time", choices: [] },
  ...custom.map((f) => ({ ...f, key: `custom.${f.key}` })),
];

export const RULE_OPS: Record<RuleKind, Partial<Record<RuleOp, string>>> = {
  text: { is: "is", isNot: "is not", has: "has in it", empty: "is empty", filled: "is filled in" },
  choice: { is: "is", isNot: "is not", empty: "is empty", filled: "is filled in" },
  tag: { is: "is", isNot: "is not", empty: "is empty", filled: "is filled in" },
  number: { is: "is", atLeast: "is at least", atMost: "is at most", empty: "is empty", filled: "is filled in" },
  date: { within: "is in the last … days", notWithin: "is not in the last … days", before: "is more than … days ago", empty: "is empty", filled: "is filled in" },
  time: { within: "is in the last … days", notWithin: "is not in the last … days", before: "is more than … days ago", empty: "never", filled: "at any time" },
};
export const needsValue = (op: RuleOp) => op !== "empty" && op !== "filled";
export const needsDays = (op: RuleOp) => op === "within" || op === "notWithin" || op === "before";

/** What is wrong with a rule, or null. */
export function ruleProblem(rule: Rule, fields: RuleField[]): string | null {
  const field = fields.find((f) => f.key === rule.field);
  if (!field) return "One rule is about a field that no longer exists.";
  if (!(rule.op in RULE_OPS[field.kind])) return `Choose how to compare "${field.label}".`;
  if (!needsValue(rule.op)) return null;
  const value = rule.value.trim();
  if (!value) return `Fill in a value for "${field.label}".`;
  if (field.kind === "number" && !Number.isFinite(Number(value))) return `"${field.label}" needs a number.`;
  if (needsDays(rule.op) && !/^\d{1,5}$/.test(value)) return `"${field.label}" needs a number of days.`;
  return null;
}

/** "91" and ten digits, or a foreign number written with + in front. Null when it is not a full number. */
export function phoneFrom(text: string): string | null {
  const raw = text.trim().replace(/^00/, "+");
  if (/[^\d\s()+.\-/]/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  if (/^91\d{10}$/.test(digits)) return digits;
  if (raw.startsWith("+")) return /^[1-9]\d{9,14}$/.test(digits) && !digits.startsWith("91") ? digits : null;
  return /^0?[1-9]\d{9}$/.test(digits) ? `91${digits.slice(-10)}` : null;
}

/** "Last order date" as "lastOrderDate". Empty when the label has no English letters or digits. */
export function keyFrom(label: string): string {
  const words = label.normalize("NFKD").replace(/[^A-Za-z0-9 _]/g, "").trim().split(/[\s_]+/).filter(Boolean);
  const key = words.map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join("");
  return (/^\d/.test(key) ? `f${key}` : key).slice(0, 40);
}

/** A value in the form it is kept in, or null when it does not fit the field. */
export function fieldValue(field: FieldDef, value: string): string | null {
  const text = value.trim();
  if (!text) return "";
  switch (field.kind) {
    case "text": return text.slice(0, 500);
    case "choice": return field.choices.find((c) => c.toLowerCase() === text.toLowerCase()) ?? null;
    case "number": { const n = Number(text.replace(/[,₹\s]/g, "")); return Number.isFinite(n) ? String(n) : null; }
    case "date": return dateFrom(text);
  }
}

/** Dates are kept as 2026-12-31. Reads that form and the Indian day/month/year. */
function dateFrom(text: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/.exec(text);
  const indian = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(text);
  const parts = iso ? [iso[1]!, iso[2]!, iso[3]!] : indian ? [indian[3]!.padStart(4, "20"), indian[2]!, indian[1]!] : null;
  if (!parts) return null;
  const date = `${parts[0]}-${parts[1]!.padStart(2, "0")}-${parts[2]!.padStart(2, "0")}`;
  const at = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(date) ? date : null;
}
