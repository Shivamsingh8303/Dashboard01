/** WhatsApp message templates: their parts, their blanks, and Meta's rules for them. Used by the server and the web app. */

export type HeaderKind = "none" | "text" | "image" | "video" | "document";
export type TemplateButton = { kind: "reply" | "url" | "phone"; text: string; /** The link or the number. */ value: string };
export type TemplateContent = {
  header: { kind: HeaderKind; text: string };
  body: string;
  footer: string;
  buttons: TemplateButton[];
  /** An example for every blank, by `Slot.key`. Meta reads them when it checks the template. */
  samples: Record<string, string>;
};
export type Category = "MARKETING" | "UTILITY";
export type TemplateStatus = "Draft" | "Pending" | "Approved" | "Rejected" | "Paused" | "Disabled";

/** A blank such as {{1}}. `button`: the number of the button whose link has it. */
export type Slot = { key: string; where: "header" | "body" | "button"; name: string; button?: number };
/** What goes into a blank: a contact's field, with `text` for when it is empty; or, without a field, always `text`. */
export type SlotValue = { field: string | null; text: string };

export const LANGUAGES: Record<string, string> = {
  en: "English", en_US: "English (US)", en_GB: "English (UK)", hi: "Hindi", gu: "Gujarati", mr: "Marathi", bn: "Bengali", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", pa: "Punjabi",
};
export const TEMPLATE_LIMITS = { header: 60, body: 1024, footer: 60, button: 25, buttons: 10, urls: 2, phones: 1 } as const;
export const MEDIA_HEADERS: HeaderKind[] = ["image", "video", "document"];
/** It has room for a picture or file in the heading, but none is added. */
export const isBare = (t: { content: TemplateContent; fileId: unknown }) => MEDIA_HEADERS.includes(t.content.header.kind) && !t.fileId;

const BLANK = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;
const names = (text: string) => [...new Set([...text.matchAll(BLANK)].map((m) => m[1]!))];

export const emptyTemplate = (): TemplateContent => ({ header: { kind: "none", text: "" }, body: "", footer: "", buttons: [], samples: {} });

export function slotsOf(t: TemplateContent): Slot[] {
  const byNumber = (a: string, b: string) => Number(a) - Number(b) || 0;
  return [
    ...(t.header.kind === "text" ? names(t.header.text) : []).map((name): Slot => ({ key: `header:${name}`, where: "header", name })),
    ...names(t.body).sort(byNumber).map((name): Slot => ({ key: `body:${name}`, where: "body", name })),
    ...t.buttons.flatMap((b, i) => (b.kind === "url" ? names(b.value) : []).map((name): Slot => ({ key: `button${i}:${name}`, where: "button", name, button: i }))),
  ];
}

export function fillBlanks(text: string, prefix: string, values: Record<string, string>): string {
  return text.replace(BLANK, (blank, name: string) => values[`${prefix}:${name}`] || blank);
}

/** Meta refuses line breaks, tabs and long gaps in what goes into a blank. */
export const cleanValue = (text: string) => text.replace(/\s+/g, " ").trim();

/** The message as one text, for the chat. */
export function plainText(t: TemplateContent, values: Record<string, string>): string {
  return [t.header.kind === "text" ? fillBlanks(t.header.text, "header", values) : "", fillBlanks(t.body, "body", values), t.footer].filter(Boolean).join("\n\n");
}

export function templateProblems(name: string, t: TemplateContent): string[] {
  const out: string[] = [];
  const max = (what: string, text: string, limit: number) => { if (text.length > limit) out.push(`${what} is too long: ${text.length} characters, up to ${limit} allowed.`); };
  if (!/^[a-z0-9_]{1,512}$/.test(name)) out.push("The name may have small letters, numbers and _ only.");

  if (t.header.kind === "text") {
    if (!t.header.text.trim()) out.push("Write the heading, or choose no heading.");
    max("The heading", t.header.text, TEMPLATE_LIMITS.header);
    if (names(t.header.text).length > 1) out.push("The heading can have one blank.");
    if (/[*_~`\n]/.test(t.header.text.replace(BLANK, ""))) out.push("The heading cannot have line breaks, * or _.");
  }
  const body = t.body.trim();
  if (!body) out.push("Write the message.");
  max("The message", t.body, TEMPLATE_LIMITS.body);
  if (/^\{\{[^}]*\}\}|\{\{[^}]*\}\}[\s.!?]*$/.test(body)) out.push("Meta does not accept a blank at the very start or end of the message. Add a few words there.");
  if (/\n{3,}/.test(t.body)) out.push("Leave at most one empty line between two paragraphs.");
  max("The small text below", t.footer, TEMPLATE_LIMITS.footer);
  if (names(t.footer).length) out.push("The small text below cannot have blanks.");

  for (const text of [t.header.kind === "text" ? t.header.text : "", t.body, ...t.buttons.filter((b) => b.kind === "url").map((b) => b.value)]) {
    const found = names(text);
    if (text.replace(BLANK, "").includes("{{")) out.push("There is an unfinished {{blank}}.");
    if (found.length && found.map(Number).sort((a, b) => a - b).some((n, i) => n !== i + 1)) out.push("Number the blanks {{1}}, {{2}}, {{3}} without leaving one out.");
  }

  if (t.buttons.length > TEMPLATE_LIMITS.buttons) out.push(`WhatsApp allows up to ${TEMPLATE_LIMITS.buttons} buttons.`);
  if (t.buttons.filter((b) => b.kind === "url").length > TEMPLATE_LIMITS.urls) out.push(`WhatsApp allows up to ${TEMPLATE_LIMITS.urls} link buttons.`);
  if (t.buttons.filter((b) => b.kind === "phone").length > TEMPLATE_LIMITS.phones) out.push("WhatsApp allows one call button.");
  const kinds = t.buttons.map((b) => b.kind === "reply");
  if (kinds.some((reply, i) => i > 0 && reply !== kinds[i - 1]) && kinds.filter((reply, i) => i > 0 && reply !== kinds[i - 1]).length > 1) out.push("Keep the reply buttons together, and the link and call buttons together.");
  const labels = t.buttons.map((b) => b.text.trim().toLowerCase());
  t.buttons.forEach((b, i) => {
    if (!b.text.trim()) { out.push("One button has no text."); return; }
    max(`"${b.text}"`, b.text, TEMPLATE_LIMITS.button);
    if (labels.indexOf(labels[i]!) !== i) out.push(`The button "${b.text}" is there twice.`);
    if (b.kind === "url" && !/^https?:\/\/[^\s{}]+\.[^\s{}]+(\{\{1\}\})?$/.test(b.value.trim())) out.push(`"${b.text}" needs a full link, starting with https://. A blank may only be at its end.`);
    if (b.kind === "phone" && !/^\+?\d{10,15}$/.test(b.value.replace(/[\s-]/g, ""))) out.push(`"${b.text}" needs a full phone number.`);
  });

  if (slotsOf(t).some((s) => !t.samples[s.key]?.trim())) out.push("Give an example for every blank. Meta reads them when it checks the template.");
  return [...new Set(out)];
}
