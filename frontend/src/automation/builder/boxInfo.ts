import { Bell, CalendarClock, CornerUpRight, Globe, Hand, Hash, HelpCircle, Hourglass, MessageSquareText, Play, Save, Send, Sheet, Split, TextSearch, Users, Wrench, Zap, type LucideIcon } from "lucide-react";
import { clockText } from "../shared/schedule.ts";
import { COMPLAINT_FIELDS, isStart, outputsOf, ruleLabel, type Box, type BoxType, type ComplaintField, type Flow, type Line } from "../shared/flow.ts";
import { silk } from "../cloth.tsx";

export const BOX_INFO: Record<BoxType, { icon: LucideIcon; about: string }> = {
  start: { icon: Play, about: "What sets this bot off" },
  message: { icon: MessageSquareText, about: "Send a text to the party" },
  question: { icon: HelpCircle, about: "Ask, then wait for the answer" },
  check: { icon: Split, about: "Take a different line for each value" },
  save: { icon: Save, about: "Keep something on the contact, or for later boxes" },
  sheet: { icon: Sheet, about: "Add a row to a Google Sheet" },
  counter: { icon: Hash, about: "Give the next number, such as a complaint number" },
  alert: { icon: Bell, about: "Tell someone in the team" },
  handover: { icon: Hand, about: "Give the chat to a person and stop" },
  complaint: { icon: Wrench, about: "Write a complaint down and give it a number" },
  goto: { icon: CornerUpRight, about: "Jump to a box that is already there" },
  trigger: { icon: Zap, about: "What sets this workflow off" },
  date: { icon: CalendarClock, about: "Work out a date before or after another" },
  template: { icon: Send, about: "Send an approved WhatsApp template" },
  wait: { icon: Hourglass, about: "Go on after some days, or on a date" },
  people: { icon: Users, about: "Run once for each party of a segment" },
  read: { icon: TextSearch, about: "Run once for each row, or look up one" },
  call: { icon: Globe, about: "Get something from it, or send it data" },
};

/** The contact's own fields, as people know them. */
export const CONTACT_FIELDS: Record<string, string> = { engagement: "Engagement", name: "Name", city: "City", salesAgent: "Sales agent" };

const PLAIN = "var(--thread-plain)";

/** Each answer has its own silk, so that a line can be followed across the canvas. */
export function threadOf(output: string, index: number): { colour: string; fallback: boolean } {
  const fallback = output === "noMatch" || output === "noInput" || output === "else" || output === "failed" || output === "none";
  return { colour: fallback ? "var(--thread-off)" : silk(index), fallback };
}

/** A thread keeps its colour through the boxes it runs through. Where two colours meet, it goes on plain. */
export function dye({ boxes, lines }: Flow): { boxes: Map<string, string>; lineOf: (line: Line) => { colour: string; fallback: boolean } } {
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const done = new Map<string, string>();
  const busy = new Set<string>();

  function lineOf(line: Line) {
    const from = byId.get(line.source);
    if (!from) return { colour: PLAIN, fallback: false };
    if (line.sourceHandle === "next" && !isStart(from)) return { colour: boxOf(from.id), fallback: false };
    return threadOf(line.sourceHandle, outputsOf(from).findIndex((o) => o.id === line.sourceHandle));
  }
  function boxOf(id: string): string {
    const known = done.get(id);
    if (known) return known;
    busy.add(id);
    const colours = new Set(lines.filter((l) => l.target === id && !(l.sourceHandle === "next" && busy.has(l.source))).map((l) => lineOf(l).colour));
    busy.delete(id);
    const colour = colours.size === 1 ? [...colours][0]! : PLAIN;
    done.set(id, colour);
    return colour;
  }
  for (const b of boxes) boxOf(b.id);
  return { boxes: done, lineOf };
}

/** One line about boxes that have no text of their own to show. */
export function summaryOf(box: Box, titleOf: (id: string) => string | null, nameOf: (id: string) => string | null, templateOf: (id: string) => string | null, segmentOf: (id: string) => string | null): string {
  switch (box.type) {
    case "save": return box.data.field ? `${CONTACT_FIELDS[box.data.field] ?? box.data.field} = ${box.data.value || "(empty)"}` : "Nothing chosen yet";
    case "counter": return box.data.name ? `${box.data.name}: ${box.data.prefix}${"1".padStart(Math.min(box.data.digits || 1, 10), "0")}` : "No counter yet";
    case "sheet": return box.data.tab ? `${box.data.tab}: ${box.data.columns.map((c) => c.header).join(", ") || "no columns yet"}` : "No sheet yet";
    case "goto": return titleOf(box.data.boxId) ?? "No box chosen yet";
    case "alert": return `${box.data.userIds.map((id) => nameOf(id) ?? "someone who left").join(", ") || "Nobody yet"}: ${box.data.text}`;
    case "handover": return box.data.userId ? `To ${nameOf(box.data.userId) ?? "someone who left"}` : "To the team";
    case "complaint": return (Object.entries(COMPLAINT_FIELDS) as [ComplaintField, string][]).filter(([key]) => box.data[key]).map(([key, name]) => `${name} = ${box.data[key]}`).join("\n") || "Nothing to write down yet";
    case "date": return `${box.data.saveAs || "(no name yet)"} = ${box.data.amount} ${box.data.unit} ${box.data.way} ${box.data.value || "now"}`;
    case "template": return `${box.data.templateId ? templateOf(box.data.templateId) ?? "A template that is gone" : "No template chosen yet"}${box.data.to ? `\nto ${box.data.to}` : ""}`;
    case "wait": {
      const { how, amount, unit, until, at } = box.data;
      const clock = at && (how === "until" || unit === "days" || unit === "months") ? `, then at ${clockText(at)}` : "";
      return `${how === "for" ? `For ${amount} ${amount === 1 ? unit.slice(0, -1) : unit}` : `Until ${until || "(no date yet)"}`}${clock}`;
    }
    case "people": {
      const { segmentId, max, gap } = box.data;
      return segmentId ? `${segmentOf(segmentId) ?? "A segment that is gone"}\nup to ${max} at a time${gap ? `, not again within ${gap === 1 ? "a day" : `${gap} days`}` : ""}` : "No segment chosen yet";
    }
    case "read": {
      const { tab, take, where } = box.data;
      return tab || where.length ? `${tab || "(no tab yet)"}: ${take === "each" ? "every row" : "the first row"}${where.map((w, i) => `${i ? " and" : " where"} ${w.column || "(column)"} ${ruleLabel(w)}`).join("")}` : "No sheet yet";
    }
    case "call": return box.data.url ? `${box.data.method} ${box.data.url.replace(/^https:\/\//, "").replace(/\?.*/s, "")}` : "No address yet";
    default: return "";
  }
}
