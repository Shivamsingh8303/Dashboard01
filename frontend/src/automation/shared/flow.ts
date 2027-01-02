/** The drawing of a bot or a workflow: its boxes, its lines, and the checks it must pass before it can go live. Used by the server and the web app. */
import { HOOK_EVENTS, type HookEvent } from "./api.ts";
import { siteOf, type ConnectionName } from "./connection.ts";
import type { SegmentName } from "./contacts.ts";
import { CLOCK, type Schedule } from "./schedule.ts";
import { MEDIA_HEADERS, slotsOf, type TemplateContent, type TemplateStatus } from "./template.ts";
import { columnWords, normalise } from "./words.ts";

export type StartMatch = "exact" | "contains" | "firstOfDay";
export type RuleOp = "equals" | "not" | "contains" | "between" | "atLeast" | "atMost" | "empty" | "filled";
/** What sets a workflow off: another program calls its address, the clock, or something that happens in this app. */
export type TriggerOn = "webhook" | "time" | HookEvent;
export type TimeUnit = "minutes" | "hours" | "days" | "months";
export const DATE_STYLES = { day: "26 Dec 2026", dayTime: "26 Dec 2026, 4:30 pm", numbers: "26/12/2026", iso: "2026-12-26" } as const;
export type DateStyle = keyof typeof DATE_STYLES;

export interface BoxData {
  start: { match: StartMatch; rows: { id: string; words: string[] }[] };
  message: { text: string };
  question: {
    text: string;
    answer: "options" | "text" | "photo";
    options: { id: string; label: string }[];
    /** Name to keep the answer under, for {{name}} later. Empty: not kept. */
    saveAs: string;
    /** Sent when the reply is not one of the options. Empty: a standard line. */
    retryText: string;
    maxRetries: number;
    /** Minutes to wait before the "No reply" line is taken. null: wait until the 24-hour window ends. */
    waitMinutes: number | null;
  };
  save: { to: "bot" | "contact"; field: string; value: string };
  check: { value: string; rules: { id: string; op: RuleOp; a: string; b: string }[] };
  counter: { name: string; prefix: string; digits: number; saveAs: string };
  sheet: { link: string; tab: string; columns: { id: string; header: string; value: string }[] };
  goto: { boxId: string };
  alert: { userIds: string[]; text: string };
  handover: { userId: string | null };
  /** Writes a complaint down under the next number. Every text may hold {{words}}. */
  complaint: Record<ComplaintField, string> & { prefix: string; digits: number; saveAs: string };
  /** The start of a workflow. `fields`: what the other program sends. `party`: the text that holds the party's number. `when`: only for "time". */
  trigger: { on: TriggerOn; fields: { id: string; name: string; example: string }[]; party: string; when?: Schedule };
  /** Works out a date before or after `value`. An empty value means now. */
  date: { value: string; way: "after" | "before"; amount: number; unit: TimeUnit; style: DateStyle; saveAs: string };
  /** `to`: another number than the party's, or empty. `values`: what goes into each blank, by `Slot.key`. */
  template: { templateId: string; to: string; values: Record<string, string>; fileId: string | null };
  /** `at`: the time of that day, such as "10:00", or empty for the very moment. Minutes and hours do not use it. */
  wait: { how: "for" | "until"; amount: number; unit: TimeUnit; until: string; at: string };
  /** Starts a run for every party of a segment. `max`: how many at a time. `gap`: days in which a party is not taken again. */
  people: { segmentId: string; max: number; gap: number };
  /** Reads a tab. "each" starts a run for every row that fits; "first" goes on with one row. `party`: the text that holds the number of a row's party. */
  read: { link: string; tab: string; take: "each" | "first"; columns: string[]; where: Condition[]; party: string };
  /** Calls another program. `connectionId`: whose key goes with it; empty or absent for none. `fields`: what is sent. `keep`: what to take out of the answer. */
  call: { method: CallMethod; url: string; connectionId?: string; headers: Pair[]; fields: Pair[]; keep: { id: string; field: string; saveAs: string }[] };
}
export type Condition = { id: string; column: string; op: RuleOp; a: string; b: string };
export type Pair = { id: string; name: string; value: string };
export const CALL_METHODS = { GET: "Get something", POST: "Send something", PUT: "Replace something", PATCH: "Change something" } as const;
export type CallMethod = keyof typeof CALL_METHODS;
export const COMPLAINT_FIELDS = { area: "Area", machineNo: "Machine number", category: "Kind of problem", issue: "What is wrong", photo: "Photo" } as const;
export type ComplaintField = keyof typeof COMPLAINT_FIELDS;

export type BoxType = keyof BoxData;
export type Box = {
  [T in BoxType]: { id: string; no: number; type: T; position: { x: number; y: number }; data: BoxData[T] };
}[BoxType];
export type Line = { id: string; source: string; sourceHandle: string; target: string };
export type Flow = { boxes: Box[]; lines: Line[] };
/** What the checks need to know about a template. */
export type TemplateInfo = { id: string; name: string; status: TemplateStatus; unsupported: string | null; content: TemplateContent; /** The sample for its heading, which goes out when a box has no file of its own. */ fileId?: string | null };
export type Problem = { boxId?: string; level: "error" | "warning"; text: string };

export const BOX_NAMES: Record<BoxType, string> = {
  start: "Start",
  message: "Send message",
  question: "Ask question",
  save: "Save value",
  check: "Check value",
  counter: "Number counter",
  sheet: "Google Sheet row",
  goto: "Go to",
  alert: "Alert team",
  handover: "Hand over",
  complaint: "Register complaint",
  trigger: "Start",
  date: "Change date",
  template: "Send template",
  wait: "Wait",
  people: "Choose parties",
  read: "Read Google Sheet",
  call: "Call another program",
};

/** A bot answers in a chat; a workflow runs through without one. */
export type FlowKind = "bot" | "workflow";
/** The boxes that can be added to each, in the order of the menu. */
export const BOXES_FOR: Record<FlowKind, BoxType[]> = {
  bot: ["message", "question", "check", "save", "sheet", "counter", "alert", "handover", "complaint", "goto"],
  workflow: ["people", "check", "template", "wait", "read", "sheet", "call", "date", "alert", "save", "counter", "goto"],
};
export const kindOf = (flow: Flow): FlowKind => (flow.boxes.some((b) => b.type === "trigger") ? "workflow" : "bot");
export const isStart = (box: Box) => box.type === "start" || box.type === "trigger";

/** WhatsApp's own limits. */
export const LIMITS = {
  text: 4096,
  textWithOptions: 1024,
  buttons: 3,
  buttonLabel: 20,
  options: 10,
  listLabel: 24,
} as const;

/** So many runs can one box start at a time. */
export const MAX_RUNS = 2000;
export const ENGAGEMENT = ["Hot", "Warm", "Cold", "Stop"] as const;

/** Words that can be used as {{word}} without filling them. Only a bot has a {{message}}. */
export const BUILT_IN_WORDS: readonly string[] = ["name", "phone", "city", "salesAgent", "engagement", "message", "date", "time"];
const COMPLAINT_WORDS = ["complaintNo", "status", "area", "machineNo", "category", "issue"];
/** What a workflow gets from the thing that set it off, besides the party's own fields. */
export const EVENT_WORDS: Record<HookEvent, string[]> = {
  "contact.added": [], "contact.changed": [], "message.received": ["message"],
  "complaint.added": COMPLAINT_WORDS, "complaint.changed": COMPLAINT_WORDS, "complaint.closed": COMPLAINT_WORDS,
};

export const NAME = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
export const WORD_IN_TEXT = /\{\{\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g;

export function newBoxData<T extends BoxType>(type: T): BoxData[T] {
  const all: BoxData = {
    start: { match: "exact", rows: [] },
    message: { text: "" },
    question: { text: "", answer: "options", options: [], saveAs: "", retryText: "", maxRetries: 2, waitMinutes: null },
    save: { to: "contact", field: "engagement", value: "" },
    check: { value: "", rules: [] },
    counter: { name: "", prefix: "", digits: 4, saveAs: "" },
    sheet: { link: "", tab: "", columns: [] },
    goto: { boxId: "" },
    alert: { userIds: [], text: "" },
    handover: { userId: null },
    complaint: { area: "", machineNo: "", category: "", issue: "", photo: "", prefix: "C-", digits: 4, saveAs: "complaintNo" },
    trigger: { on: "webhook", fields: [], party: "" },
    date: { value: "{{date}}", way: "after", amount: 1, unit: "days", style: "day", saveAs: "" },
    template: { templateId: "", to: "", values: {}, fileId: null },
    wait: { how: "for", amount: 1, unit: "days", until: "", at: "" },
    people: { segmentId: "", max: 200, gap: 6 },
    read: { link: "", tab: "", take: "each", columns: [], where: [], party: "" },
    call: { method: "GET", url: "", headers: [], fields: [], keep: [] },
  };
  return all[type];
}

/** The lines that can leave a box: the ID used in `Line.sourceHandle`, and the words shown beside it. */
export function outputsOf(box: Box): { id: string; label: string }[] {
  switch (box.type) {
    case "start":
      return box.data.match === "firstOfDay"
        ? [{ id: "next", label: "First message of the day" }]
        : box.data.rows.map((r) => ({ id: `row:${r.id}`, label: r.words.join(" / ") }));
    case "question": {
      const answers = box.data.answer === "text"
        ? [{ id: "next", label: "Any answer" }]
        : box.data.answer === "photo" ? [{ id: "next", label: "Photo" }, { id: "noMatch", label: "No photo" }]
        : [...box.data.options.map((o) => ({ id: `opt:${o.id}`, label: o.label })), { id: "noMatch", label: "Wrong answer" }];
      return box.data.waitMinutes ? [...answers, { id: "noInput", label: "No reply" }] : answers;
    }
    case "check":
      return [...box.data.rules.map((r) => ({ id: `rule:${r.id}`, label: ruleLabel(r) })), { id: "else", label: "Anything else" }];
    case "trigger":
      return [{ id: "next", label: box.data.on === "webhook" ? "Data comes in" : box.data.on === "time" ? "It is time" : HOOK_EVENTS[box.data.on] }];
    case "template":
      return [{ id: "next", label: "Sent" }, { id: "failed", label: "Not sent" }];
    case "people":
      return [{ id: "next", label: "For each party" }, { id: "none", label: "Nobody" }];
    case "read":
      return box.data.take === "each" ? [{ id: "next", label: "For each row" }, { id: "none", label: "No row fits" }] : [{ id: "next", label: "Found" }, { id: "none", label: "Not found" }];
    case "call":
      return [{ id: "next", label: "It answered" }, { id: "failed", label: "It did not work" }];
    case "goto":
    case "handover":
      return [];
    default:
      return [{ id: "next", label: "" }];
  }
}

export function ruleLabel(r: { op: RuleOp; a: string; b: string }): string {
  switch (r.op) {
    case "equals": return `is ${r.a}`;
    case "not": return `is not ${r.a}`;
    case "contains": return `has ${r.a}`;
    case "between": return `${r.a} to ${r.b}`;
    case "atLeast": return `${r.a} or more`;
    case "atMost": return `${r.a} or less`;
    case "empty": return "is empty";
    case "filled": return "is not empty";
  }
}
export const needsValue = (op: RuleOp) => op !== "empty" && op !== "filled";

export function sheetIdFrom(link: string): string | null {
  const text = link.trim();
  const inLink = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(text);
  if (inLink) return inLink[1]!;
  return /^[A-Za-z0-9_-]{20,}$/.test(text) ? text : null;
}

export function boxTitle(box: Box): string {
  return `${box.no}. ${BOX_NAMES[box.type]}`;
}

/** What is wrong with a drawing. An error stops it from going live; a warning does not. The rest is what the boxes of a workflow can use. */
export function validateFlow(flow: Flow, templates: TemplateInfo[] = [], connections: ConnectionName[] = [], segments: SegmentName[] = []): Problem[] {
  const problems: Problem[] = [];
  const kind = kindOf(flow);
  const starts = flow.boxes.filter(isStart);
  if (starts.length !== 1) problems.push({ level: "error", text: `The ${kind} needs one start box.` });

  for (const box of flow.boxes) {
    if (!isStart(box) && !BOXES_FOR[kind].includes(box.type)) problems.push({ boxId: box.id, level: "error", text: `This box does not work in a ${kind}. Remove it.` });
    else for (const text of boxErrors(box, flow, templates, connections, segments)) problems.push({ boxId: box.id, level: "error", text });
  }
  const looping = loopWithoutQuestion(flow);
  if (looping) {
    problems.push({ boxId: looping, level: "error", text: `From here the boxes go round and never stop. ${kind === "bot" ? "Put a question in the loop, or remove" : "Remove"} the line back.` });
  }

  // Boxes that run once for each row or party, and those among them that know the party.
  const perRow = new Set<string>(), withParty = new Set<string>();
  for (const box of flow.boxes) {
    if (!startsRuns(box)) continue;
    const after = reachable(flow, flow.lines.find((l) => l.source === box.id && l.sourceHandle === "next")?.target);
    for (const id of after) { perRow.add(id); if (box.type === "people" || box.data.party.trim()) withParty.add(id); }
  }
  const start = starts[0]?.type === "trigger" ? starts[0] : null;
  for (const box of flow.boxes) {
    if (startsRuns(box) && perRow.has(box.id)) problems.push({ boxId: box.id, level: "error", text: `A box before this one already starts a run for each row or party. ${box.type === "read" ? "Take one row here." : "Remove this box."}` });
    if (!start || !needsParty(box) || withParty.has(box.id)) continue;
    if (start.data.on === "time") problems.push({ boxId: box.id, level: "error", text: `No party is known here. Put "${BOX_NAMES.people}" before it, or read a Google Sheet and say which column has the party's number${box.type === "template" ? ". Or send to another number" : ""}.` });
    if (start.data.on === "webhook" && !start.data.party.trim() && !problems.some((p) => p.text === NO_PARTY)) problems.push({ boxId: start.id, level: "error", text: NO_PARTY });
  }

  const reached = reachable(flow, starts[0]?.id);
  const known = knownWords(flow);
  for (const box of flow.boxes) {
    if (starts.length && !reached.has(box.id)) problems.push({ boxId: box.id, level: "warning", text: "This box never runs, because no line leads to it." });
    const unknown = new Set(textsOf(box).flatMap((t) => [...t.matchAll(WORD_IN_TEXT)].map((m) => m[1]!)).filter((w) => !known.has(w)));
    for (const word of unknown) problems.push({ boxId: box.id, level: "warning", text: `Nothing in this ${kind} fills {{${word}}}. It stays empty unless the contact has that field.` });
  }
  return problems;
}

/** The boxes after it run many times, each time on their own. */
const startsRuns = (box: Box): box is Extract<Box, { type: "people" } | { type: "read" }> => box.type === "people" || (box.type === "read" && box.data.take === "each");
const NO_PARTY = "Say which field has the party's number.";

function boxErrors(box: Box, flow: Flow, templates: TemplateInfo[], connections: ConnectionName[], segments: SegmentName[]): string[] {
  const out: string[] = [];
  const connected = (output: string) =>
    flow.lines.some((l) => l.source === box.id && l.sourceHandle === output && flow.boxes.some((b) => b.id === l.target));

  switch (box.type) {
    case "start": {
      if (box.data.match === "firstOfDay") {
        if (!connected("next")) out.push("The start box is not connected to anything.");
        break;
      }
      if (!box.data.rows.length) out.push("Add at least one word or button that starts this bot.");
      const seen = new Set<string>();
      for (const row of box.data.rows) {
        const words = row.words.filter((w) => w.trim());
        if (!words.length) { out.push("One start row is empty. Write a word in it or remove it."); continue; }
        for (const word of words) {
          if (seen.has(normalise(word))) out.push(`"${word}" is there twice.`);
          seen.add(normalise(word));
        }
        if (!connected(`row:${row.id}`)) out.push(`"${words.join(" / ")}" is not connected to anything.`);
      }
      break;
    }
    case "message":
      out.push(...textErrors(box.data.text, LIMITS.text, "Write the message."));
      break;
    case "question": {
      const d = box.data;
      out.push(...textErrors(d.text, d.answer === "options" ? LIMITS.textWithOptions : LIMITS.text, "Write the question."));
      if (d.retryText.trim()) out.push(...textErrors(d.retryText, LIMITS.textWithOptions, ""));
      if (d.saveAs.trim()) out.push(...nameErrors(d.saveAs));
      if (d.waitMinutes !== null && !(d.waitMinutes >= 1 && d.waitMinutes <= 1440)) out.push("The waiting time must be between 1 and 1440 minutes.");
      if (d.answer !== "options") break;
      if (!d.options.length) out.push("Add at least one option.");
      if (d.options.length > LIMITS.options) out.push(`WhatsApp allows up to ${LIMITS.options} options.`);
      const max = d.options.length > LIMITS.buttons ? LIMITS.listLabel : LIMITS.buttonLabel;
      const seen = new Set<string>();
      for (const o of d.options) {
        const label = o.label.trim();
        if (!label) { out.push("One option is empty."); continue; }
        if (label.length > max) out.push(`"${label}" is too long: up to ${max} characters with this many options.`);
        if (seen.has(normalise(label))) out.push(`The option "${label}" is there twice.`);
        seen.add(normalise(label));
        if (!connected(`opt:${o.id}`)) out.push(`The option "${label}" is not connected to anything.`);
      }
      break;
    }
    case "save": {
      const { to, field, value } = box.data;
      out.push(...nameErrors(field));
      if (to === "contact" && field.trim() === "phone") out.push("A contact's phone number cannot be changed.");
      if (to === "contact" && field.trim() === "engagement" && !value.includes("{{") && !ENGAGEMENT.some((e) => e === value.trim())) {
        out.push("Engagement must be Hot, Warm, Cold or Stop.");
      }
      out.push(...blankErrors(value));
      break;
    }
    case "check":
      if (!box.data.value.trim()) out.push("Choose the value to check.");
      if (!box.data.rules.length) out.push("Add at least one rule.");
      for (const r of box.data.rules) {
        if (r.op === "between") {
          if ([r.a, r.b].some((n) => n.trim() === "" || Number.isNaN(Number(n)))) out.push("A \"between\" rule needs two numbers.");
        } else if (needsValue(r.op) && !r.a.trim()) out.push("One rule has nothing to compare with.");
        else if ((r.op === "atLeast" || r.op === "atMost") && Number.isNaN(Number(r.a))) out.push(`"${r.a}" is not a number.`);
      }
      break;
    case "counter":
      if (!box.data.name.trim()) out.push("Give the counter a name.");
      out.push(...nameErrors(box.data.saveAs));
      out.push(...digitErrors(box.data.digits));
      break;
    case "sheet":
      if (!sheetIdFrom(box.data.link)) out.push("Paste the Google Sheet link.");
      if (!box.data.tab.trim()) out.push("Write the name of the sheet's tab.");
      if (!box.data.columns.length) out.push("Add at least one column.");
      if (box.data.columns.some((c) => !c.header.trim())) out.push("One column has no heading.");
      for (const c of box.data.columns) out.push(...blankErrors(c.value));
      break;
    case "goto": {
      const target = flow.boxes.find((b) => b.id === box.data.boxId);
      if (!target || isStart(target) || target.id === box.id) out.push("Choose the box to go to.");
      break;
    }
    case "alert":
      if (!box.data.userIds.length) out.push("Choose who gets the alert.");
      out.push(...textErrors(box.data.text, LIMITS.text, "Write the alert."));
      break;
    case "handover":
      break;
    case "complaint": {
      const texts = (Object.keys(COMPLAINT_FIELDS) as ComplaintField[]).map((f) => box.data[f]);
      if (!texts.some((t) => t.trim())) out.push("Fill in at least one line about the complaint.");
      for (const t of texts) out.push(...blankErrors(t));
      out.push(...nameErrors(box.data.saveAs), ...digitErrors(box.data.digits));
      break;
    }
    case "trigger": {
      const names = box.data.on === "webhook" ? box.data.fields.map((f) => f.name.trim()) : [];
      for (const name of names) out.push(...nameErrors(name));
      for (const name of new Set(names.filter((n, i) => n && names.indexOf(n) !== i))) out.push(`The field "${name}" is there twice.`);
      if (box.data.on === "time") {
        const { when } = box.data;
        if (!when || !CLOCK.test(when.at)) out.push("Choose the time of the day.");
        if (when?.every === "week" && !when.days.length) out.push("Choose at least one day of the week.");
      }
      if (!connected("next")) out.push("The start box is not connected to anything.");
      break;
    }
    case "date":
      if (!(Number.isInteger(box.data.amount) && box.data.amount >= 0 && box.data.amount <= 10_000)) out.push("Write how many, as a whole number.");
      out.push(...blankErrors(box.data.value), ...nameErrors(box.data.saveAs));
      break;
    case "template": {
      const { templateId, to, values, fileId } = box.data;
      out.push(...blankErrors(to));
      const template = templates.find((t) => t.id === templateId);
      if (!template) { out.push(templateId ? "This template no longer exists. Choose another." : "Choose a template."); break; }
      if (template.status !== "Approved") out.push(`Meta has not approved "${template.name}", or has stopped it.`);
      if (template.unsupported) out.push(template.unsupported);
      for (const slot of slotsOf(template.content)) out.push(...textErrors(values[slot.key] ?? "", LIMITS.textWithOptions, `Say what goes into {{${slot.name}}}.`));
      if (MEDIA_HEADERS.includes(template.content.header.kind) && !fileId && !template.fileId) out.push("Add the picture or file for the heading.");
      break;
    }
    case "wait": {
      const { how, amount, until, at } = box.data;
      if (how === "for" && !(Number.isInteger(amount) && amount >= 1 && amount <= 1000)) out.push("Write how long to wait, as a whole number up to 1000.");
      if (how === "until") out.push(...textErrors(until, 500, "Write the date to wait for."));
      if (at && !CLOCK.test(at)) out.push("Choose the time of the day.");
      break;
    }
    case "people": {
      const { segmentId, max, gap } = box.data;
      if (!segments.some((s) => s.id === segmentId)) out.push(segmentId ? "This segment no longer exists. Choose another." : "Choose a segment.");
      if (!(Number.isInteger(max) && max >= 1 && max <= MAX_RUNS)) out.push(`Write how many parties at a time, from 1 to ${MAX_RUNS}.`);
      if (!(Number.isInteger(gap) && gap >= 0 && gap <= 60)) out.push("Write for how many days a party is left alone, from 0 to 60.");
      break;
    }
    case "read": {
      const { link, tab, take, columns, where, party } = box.data;
      if (!sheetIdFrom(link)) out.push("Paste the Google Sheet link.");
      if (!tab.trim()) out.push("Write the name of the sheet's tab.");
      if (!columns.length) out.push("Read the headings of the sheet.");
      if (take === "first" && !where.length) out.push("Say which row to find: add a condition.");
      for (const w of where) {
        if (!w.column.trim()) out.push("Choose a column in each condition.");
        else if (needsValue(w.op) && (!w.a.trim() || (w.op === "between" && !w.b.trim()))) out.push(`Say what "${w.column}" is compared with.`);
        out.push(...blankErrors(w.a), ...blankErrors(w.b));
      }
      out.push(...blankErrors(party));
      break;
    }
    case "call": {
      const { method, url, connectionId, headers, fields, keep } = box.data;
      if (!/^https:\/\/[^\s/?#{}]+([/?#]|$)/.test(url.trim())) out.push("Write an address that starts with https://. {{Words}} can only come after the name of the site.");
      out.push(...blankErrors(url));
      if (connectionId) {
        const chosen = connections.find((c) => c.id === connectionId);
        if (!chosen) out.push("The chosen connection was deleted. Choose another.");
        else if (siteOf(url) !== chosen.site) out.push(`The key of "${chosen.name}" is only for ${chosen.site}. Change the address or the connection.`);
      }
      if (headers.some((h) => !/^[A-Za-z0-9_-]+$/.test(h.name.trim()))) out.push("Give each header a name of letters, numbers and -.");
      if (method !== "GET" && fields.some((f) => !f.name.trim())) out.push("One field that is sent has no name.");
      for (const { value } of [...headers, ...(method === "GET" ? [] : fields)]) out.push(...blankErrors(value));
      for (const k of keep) { if (!k.field.trim()) out.push("One value to keep has no field."); out.push(...nameErrors(k.saveAs)); }
      break;
    }
  }
  return out;
}

const needsParty = (box: Box) => (box.type === "template" && !box.data.to.trim()) || (box.type === "save" && box.data.to === "contact");

function textErrors(text: string, max: number, ifEmpty: string): string[] {
  if (!text.trim()) return [ifEmpty];
  const out = blankErrors(text);
  if (text.length > max) out.push(`The text is too long: ${text.length} characters, up to ${max} allowed here.`);
  return out;
}

function blankErrors(text: string): string[] {
  const out = [...text.matchAll(/\[\[.*?\]\]/gs)].map((m) => `Fill in ${m[0]}.`);
  if (text.replace(WORD_IN_TEXT, "").includes("{{")) out.push("There is an unfinished {{word}}. Use letters, numbers and _ between the brackets.");
  return out;
}

const digitErrors = (digits: number) => (digits >= 1 && digits <= 10 ? [] : ["The number of digits must be between 1 and 10."]);

function nameErrors(name: string): string[] {
  return NAME.test(name.trim()) ? [] : [`"${name}" cannot be used as a name. Use letters, numbers and _, starting with a letter.`];
}

/** Every text in a box that may hold {{words}}. */
function textsOf(box: Box): string[] {
  switch (box.type) {
    case "message": case "alert": return [box.data.text];
    case "question": return [box.data.text, box.data.retryText];
    case "save": case "check": case "date": return [box.data.value];
    case "sheet": return box.data.columns.map((c) => c.value);
    case "complaint": return (Object.keys(COMPLAINT_FIELDS) as ComplaintField[]).map((f) => box.data[f]);
    case "trigger": return [box.data.party];
    case "template": return [box.data.to, ...Object.values(box.data.values)];
    case "wait": return box.data.how === "until" ? [box.data.until] : [];
    case "read": return [...box.data.where.flatMap((w) => [w.a, w.b]), box.data.take === "each" ? box.data.party : ""];
    case "call": return [box.data.url, ...[...box.data.headers, ...(box.data.method === "GET" ? [] : box.data.fields)].map((p) => p.value)];
    default: return [];
  }
}

/** What a workflow's start box brings in. */
export const incomingWords = ({ on, fields }: BoxData["trigger"]): string[] => (on === "webhook" ? fields.map((f) => f.name.trim()).filter(Boolean) : on === "time" ? [] : EVENT_WORDS[on]);

/** Every {{word}} that something fills: what comes in, the drawing's own, and the built-in ones. */
export function knownWords(flow: Flow): Set<string> {
  const known = new Set<string>();
  for (const b of flow.boxes) if (b.type === "trigger") incomingWords(b.data).forEach((w) => known.add(w));
  for (const w of BUILT_IN_WORDS) if (w !== "message" || kindOf(flow) === "bot") known.add(w);
  for (const b of flow.boxes) {
    if (b.type === "question" || b.type === "counter" || b.type === "complaint" || b.type === "date") known.add(b.data.saveAs.trim());
    if (b.type === "save") known.add(b.data.field.trim());
    if (b.type === "read") columnWords(b.data.columns).forEach((w) => known.add(w));
    if (b.type === "call") b.data.keep.forEach((k) => known.add(k.saveAs.trim()));
  }
  known.delete("");
  return known;
}

/** The boxes that can run straight after this one. */
function nextBoxes(flow: Flow, box: Box): string[] {
  const byLine = flow.lines.filter((l) => l.source === box.id).map((l) => l.target);
  return box.type === "goto" ? [box.data.boxId] : byLine;
}

function reachable(flow: Flow, startId: string | undefined): Set<string> {
  const seen = new Set<string>();
  const todo = startId ? [startId] : [];
  while (todo.length) {
    const id = todo.pop()!;
    const box = flow.boxes.find((b) => b.id === id);
    if (!box || seen.has(id)) continue;
    seen.add(id);
    todo.push(...nextBoxes(flow, box));
  }
  return seen;
}

/** A box on a loop that has no question in it, or null. Questions wait for the party, so a loop through one is safe. */
function loopWithoutQuestion(flow: Flow): string | null {
  const state = new Map<string, "open" | "done">();
  const visit = (id: string): string | null => {
    const box = flow.boxes.find((b) => b.id === id);
    if (!box || box.type === "question" || state.get(id) === "done") return null;
    if (state.get(id) === "open") return id;
    state.set(id, "open");
    for (const next of nextBoxes(flow, box)) {
      const found = visit(next);
      if (found) return found;
    }
    state.set(id, "done");
    return null;
  };
  for (const box of flow.boxes) {
    const found = visit(box.id);
    if (found) return found;
  }
  return null;
}
