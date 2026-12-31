// Chat questions about late work in the FMS sheets: "Late work in <system>", "Which doers have the most late FMS work?",
// "FMS work due today". Answers only when the question is clearly about this; anything else gives null.
import { rightNow, toIso } from "./stats.js";

const plain = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const inside = (q, name) => { const n = plain(name); return n.length >= 3 && ` ${q} `.includes(` ${n} `); };
const LATE = /\b(late|overdue)( now)?( fms)?( ka)? (work|kaam|kam|jobs?|tasks?)\b|\b(stuck|atka|atki|atke|ruka|ruke|phasa|fasa)\b/;
const day = (n) => toIso(n).split("-").reverse().join("/");

// The parts of the question, or null. Needs no numbers, so it also tells whether the sheets are needed at all.
export function readQuestion(question, list) {
  const q = plain(question);
  if (/\b(score|month|week|yesterday|kal|mahine|hafte|year)\b/.test(q)) return null;
  const late = LATE.test(q), fms = /\bfms\b/.test(q), due = /\bdue today\b|\baaj (ka|ke) (kaam|kam|due)\b/.test(q);
  if (!late && !(fms && due)) return null;
  const longest = (names) => names.filter((n) => inside(q, n)).sort((a, b) => b.length - a.length)[0];
  const system = longest(list.map((s) => s.name)), doer = system ? null : longest(list.flatMap((s) => s.doers));
  if (!fms && !system) return null;
  if (due && !late) return { kind: "due" };
  if (system) return { kind: "system", system };
  if (/\b(stuck|atka|atki|atke|ruka|ruke|phasa|fasa|stages?)\b/.test(q) && !doer) return { kind: "stage" };
  if (doer) return { kind: "doer", doer };
  if (/\b(who|doers?|whose|kiska|kiske|kisne|kaun|people)\b/.test(q) && !/\bwhich fms\b|\bkaun ?s[ai] fms\b/.test(q)) return { kind: "doers" };
  return { kind: "systems" };
}

export function fmsAnswer(question, list, now, hing) {
  const ask = readQuestion(question, list);
  if (!ask) return null;
  if (!list.some((s) => s.readAt)) return { text: hing ? "FMS sheets abhi padhi ja rahi hain. Kuch minute baad phir puchhiye." : "The FMS sheets are still being read. Please ask again in a few minutes." };
  const read = Math.min(...list.filter((s) => s.readAt).map((s) => s.readAt)), readAt = new Date(read).toISOString(), meta = { source: "FMS sheets, work tabs", period: `Open jobs with a Plan date before ${day(now)}`, filters: "none", readAt };
  if (ask.kind === "due") {
    const n = rightNow(list, now);
    return { meta: { ...meta, period: day(now) }, text: hing ? `Aaj FMS mein ${n.dueToday} kaam due hain, ${n.dueOpen} abhi khule hain. Aaj ${n.doneToday} kaam done mark hue.` : `${n.dueToday} FMS jobs are due today and ${n.dueOpen} of them are still open. ${n.doneToday} jobs were marked done today.` };
  }
  const groups = new Map();
  let count = 0, oldest = 0;
  const only = ask.system && list.find((s) => s.name === ask.system), want = ask.doer?.toLowerCase();
  for (const s of only ? [only] : list) for (let i = 0; i < s.work.length; i += 5) {
    const p = s.work[i], doer = s.doers[s.work[i + 3]];
    if (s.work[i + 1] || p >= now || (want && doer.toLowerCase() !== want)) continue;
    const name = ask.kind === "systems" || ask.kind === "doer" ? s.name : ask.kind === "stage" ? `${s.stages[s.work[i + 2]].name} (${s.name})` : doer || "No doer name", k = name.toLowerCase(), g = groups.get(k) || groups.set(k, { name, n: 0, old: 0 }).get(k);
    g.n++; count++; g.old = Math.max(g.old, now - p); oldest = Math.max(oldest, now - p);
  }
  const about = only ? only.name : ask.doer || "", label = { system: "Doer", doer: "System", systems: "System", doers: "Doer", stage: "Stage" }[ask.kind], top = [...groups.values()].sort((a, b) => b.n - a.n);
  if (!count) return { meta, text: only && !only.jobs.length ? (hing ? `${about} ke numbers sheet se nahi mil rahe.` : `There are no numbers from the sheet of ${about}.`) : hing ? `${about ? `${about}: ` : ""}FMS mein koi late kaam nahi hai.` : `${about ? `${about}: ` : ""}no late work in the FMS sheets.` };
  const first = top[0];
  return {
    meta,
    text: hing ? `${about ? `${about}: ` : "Sabhi FMS: "}${count} kaam abhi late hain, sabse purana ${oldest} din se. Sabse zyada: ${first.name}, ${first.n} kaam.` : `${about ? `${about}: ` : "All FMS: "}${count} jobs are late now, the oldest for ${oldest} days. The most: ${first.name}, ${first.n} jobs.`,
    table: { columns: [label, "Late now", "Oldest (days)"], rows: top.slice(0, 15).map((g) => [g.name, g.n, g.old]) },
  };
}
