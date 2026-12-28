// Questions about systems (FMS, checklists) and about how things work, answered with no AI call.
// Strict: if a word is not understood, null is returned and the AI answers instead.
import { isWhy } from "./gemini.js";
import { GUIDE, guideTopic } from "./knowledge.js";
import { findFaq } from "./faq.js";
import { processAnswer } from "./fmsProcess.js";
import { findDepartments, findSystem, metaOf, namedInFull, querySystems, rolesOf, RUNNING } from "./systems.js";

const set = (s) => new Set(s.split(" "));
const FILL = set("most more zyada jyada the is are what whats which who me show tell give of for a an how please in our all with has have do we and there currently now right list lists name names please details detail info information report status work working works department departments dept depts " +
  "ka ki ke ko kya hai hain ho batao bataiye bata do dikhao mujhe sabse kaun kaunsa kaunsi kaunse kon konsa konse kis kiska kiske kisme jo wala wale wali me mein se abhi aur sab sabhi saare sare hamare humare apne raha rahe rahi kaam hue hua wise");
const STATUS = [
  ["Roll out", set("running run chal chalu live active rollout roll out rolled")], ["HOLD", set("hold ruka ruke paused")],
  ["Closed", set("closed close band")], ["Alignment Stage", set("alignment")], ["Creation Stage", set("creation banne ban")], ["Planned", set("planned")],
];
const SORT = [
  ["most_pending", set("pending baki baaki")], ["most_late", set("late delay delayed der deri")],
  ["lowest_score", set("lowest worst weak weakest kharab bekar bottom kam poor")], ["highest_score", set("highest best top achha accha acha badhiya")],
];
const FORMAT = { fms: "FMS", checklist: "Checklist", checklists: "Checklist", pms: "PMS", ims: "IMS" };
const SYSTEM = set("system systems");
const COUNT = set("kitne kitna kitni many count total number kul");
const SCORE = set("score scores scoring ranking rank performance perform");
const PERIOD = set("today aaj yesterday kal week weekly month monthly mahina mahine last this pichhle pichle is year today's din days january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec");
const HING = /\b(ka|ki|ke|kya|hai|hain|kitne|kitna|kitni|batao|bataiye|dikhao|kaun|kaunse|konse|wale|wala|wali|kaise|kese|kaisa|kahan|kaha|kab|aata|aati|hoti|hota|hum|chal|chalu|sabse|kharab|samjhao|matlab|me|mein|abhi|baki|baaki)\b/i;
export const lang = (q) => (HING.test(q) ? "hing" : "en");
const tokens = (q) => q.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'\s]+/gu, " ").trim().split(/\s+/);

const WORDS = /\b(fms|systems?|checklists?|pms|ims)\b/i;
export const mentionsSystem = (q) => WORDS.test(q);

export function parseSystemsQuestion(question) {
  const list = tokens(question);
  if (!list[0] || list.length > 18) return null;
  const q = { status: null, sort: null, format: null, limit: null, count: false, plural: false, score: false, period: false, rest: [], word: false };
  for (const w of list) {
    const st = STATUS.find(([, s]) => s.has(w)), so = SORT.find(([, s]) => s.has(w));
    if (FORMAT[w]) { q.format = FORMAT[w]; q.word = true; if (w === "checklists") q.plural = true; }
    else if (SYSTEM.has(w)) { q.word = true; if (w === "systems") q.plural = true; }
    else if (st) { if (q.status && q.status !== st[0]) return null; q.status = st[0]; }
    else if (so) { if (q.sort && q.sort !== so[0]) return null; q.sort = so[0]; }
    else if (/^\d{1,2}$/.test(w)) { q.limit = +w; q.rest.push(w); }
    else if (COUNT.has(w)) q.count = true;
    else if (SCORE.has(w)) q.score = true;
    else if (PERIOD.has(w)) q.period = true;
    else if (!FILL.has(w)) q.rest.push(w);
    if (/^(sab|sabhi|saare|sare|all|list|wale|kaunse|konse|kis|kisme|which)$/.test(w)) q.plural = true;
  }
  if (q.limit && q.rest.length === 1) q.rest = []; // "top 5 fms": a number, not part of a name
  else q.limit = null;
  return q;
}

const n = (v) => (v == null ? "-" : v.toLocaleString("en-IN"));
const score = (v) => (v == null ? "-" : v.toFixed(2));
const scored = (s) => s.score != null;

const T = {
  en: {
    head: (s) => `${s.name}${s.department ? ` (${s.department})` : ""}: ${s.status === RUNNING ? "running (Roll out)" : s.status}`,
    score: (s) => `, score ${score(s.score)}.`, noScore: (s) => (/no need/i.test(s.scoring) ? ". This system is not scored." : ". No score: nothing was planned in this period, or the sheet has no figures for it."),
    acts: (s) => `- Planned ${n(s.planned)}, done ${n(s.done)}, pending ${n(s.pending)}\n- On time ${n(s.onTime)}, late ${n(s.late)}`,
    choose: (l) => `More than one system matches. Which one?\n${l}`,
    counts: (t, l) => `There are ${t} systems in total.\n${l}`, matching: (c, w) => `${c} ${w}.`, none: (w) => `No match: ${w}.`,
    rank: { lowest_score: "Lowest score", highest_score: "Best score", most_pending: "Most pending work", most_late: "Most late work" },
    period: (p) => `Systems are scored only for ${p}; other periods are not in the sheet.`, zero: "0 is the best score; more negative is worse.", noRank: "No system matches this.",
  },
  hing: {
    head: (s) => `${s.name}${s.department ? ` (${s.department})` : ""}: ${s.status === RUNNING ? "chal raha hai (Roll out)" : s.status}`,
    score: (s) => `, score ${score(s.score)}.`, noScore: (s) => (/no need/i.test(s.scoring) ? ". Is system ki scoring nahi hoti." : ". Score nahi hai: is period me kuch planned nahi tha, ya sheet me iske numbers nahi hain."),
    acts: (s) => `- Planned ${n(s.planned)}, done ${n(s.done)}, pending ${n(s.pending)}\n- On time ${n(s.onTime)}, late ${n(s.late)}`,
    choose: (l) => `Ek se zyada system match ho rahe hain. Kaunsa chahiye?\n${l}`,
    counts: (t, l) => `Total ${t} systems hain.\n${l}`, matching: (c, w) => `${c} ${w}.`, none: (w) => `Koi match nahi mila: ${w}.`,
    rank: { lowest_score: "Sabse kam score", highest_score: "Sabse achha score", most_pending: "Sabse zyada pending", most_late: "Sabse zyada late" },
    period: (p) => `Systems ka score sirf ${p} ka milta hai; doosra period sheet me nahi hai.`, zero: "0 sabse achha score hai; zyada negative matlab kharab.", noRank: "Is tarah ka koi system nahi mila.",
  },
};

const table = (list, withRole) => ({
  columns: ["System", "Department", "Format", "Status", "PC", ...(withRole ? ["Role"] : []), "Score", "Planned", "Done", "Pending", "Late"],
  rows: list.map((s) => [s.name, s.department || "-", s.format || "-", s.status, s.pc || "-", ...(withRole ? [s.role] : []), score(s.score), ...(scored(s) ? [n(s.planned), n(s.done), n(s.pending), n(s.late)] : ["-", "-", "-", "-"])]),
});
const SUGGEST = ["Sabse kharab system", "Sabse zyada pending FMS", "Hold wale systems", "Score formula"];

function detail(t, s, data, q) {
  const people = [["Format", s.format], ["PC", s.pc], ["HOD", s.hod], ["Owner", s.owner]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(", ");
  const text = [t.head(s) + (scored(s) ? t.score(s) : t.noScore(s)), scored(s) && t.acts(s), people && `- ${people}`, q.period && t.period(data.period)].filter(Boolean).join("\n");
  return { text, meta: metaOf(data, [`System: ${s.name}`]), suggestions: SUGGEST };
}

// "Part Payment FMS ka PC kaun hai": one live field of one system.
const FIELD = [["pc", "PC", /\bpc\b/i], ["hod", "HOD", /\bhod\b/i], ["owner", "Owner", /\bowner\b/i]];
async function fieldAnswer(question, l, getSystems) {
  const hits = FIELD.filter(([, , re]) => re.test(question));
  if (hits.length !== 1 || !WORDS.test(question) || isWhy(question)) return null;
  const [key, label, re] = hits[0], data = await getSystems();
  // The full name is taken out first, because names can hold words like "score" or "creation".
  const named = namedInFull(question, data.systems), own = named ? set(tokens(named.name).join(" ")) : null;
  const q = parseSystemsQuestion(tokens(question).filter((w) => !own?.has(w)).join(" ").replace(re, " "));
  if (!q || q.status || q.sort || q.score || q.count || Boolean(named) === q.rest.length > 0) return null;
  const found = named ? { hit: named } : findSystem(q.rest.join(" "), data.systems), s = found.hit;
  if (!s) return found.choices ? { fn: "system:choices", text: T[l].choose(found.choices.map((x) => `- ${x.name} (${x.status})`).join("\n")), suggestions: found.choices.slice(0, 4).map((x) => `${x.name.slice(0, 60)} system ${label}`) } : null;
  const v = s[key];
  const text = l === "hing" ? (v ? `${s.name} ka ${label}: ${v}.` : `${s.name} ka ${label} System Details sheet me nahi likha hai.`) : (v ? `${label} of ${s.name}: ${v}.` : `The System Details sheet has no ${label} for ${s.name}.`);
  return { fn: `system:${key}`, text, meta: metaOf(data, [`System: ${s.name}`]), suggestions: [`${s.name.slice(0, 60)} system status`, ...SUGGEST.slice(0, 2)] };
}

// Exact common questions, FMS steps and single fields first: each is strict and returns null when it is not sure.
export async function systemsAnswer(question, getSystems) {
  const l = lang(question);
  const faq = findFaq(question);
  if (faq) return { fn: "faq", text: faq[l], suggestions: ["FMS structure", "Score formula", "Sabse kharab system"] };
  return processAnswer(question, l) || await fieldAnswer(question, l, getSystems) || liveAnswer(question, getSystems);
}

// -> { text, meta?, table?, suggestions?, fn } or null
export async function liveAnswer(question, getSystems) {
  const l = lang(question), t = T[l];
  const topic = guideTopic(question);
  if (topic) return { fn: `guide:${topic}`, text: GUIDE[topic][l], suggestions: ["How does data reach the master sheet", "FMS structure", "System steps", "How is a system scored"].filter((s) => guideTopic(s) !== topic).slice(0, 3) };

  const q = isWhy(question) ? null : parseSystemsQuestion(question);
  if (!q || (!q.word && q.rest.length < 2)) return null; // without the word FMS/system, only a longer name counts
  const data = await getSystems();
  const all = data.systems, phrase = q.rest.join(" ");
  const filters = { status: q.status, sort: q.sort, format: q.format };

  if (phrase) {
    const named = namedInFull(question, all), inName = named && new Set(tokens(named.name));
    const full = named && q.rest.every((w) => inName.has(w)) && (named.status === RUNNING || findSystem(phrase, all).hit === named) ? named : null;
    const found = full ? { hit: full, exact: true } : findSystem(phrase, all), dept = q.word && findDepartments(phrase, all).length > 0;
    const wrongKind = found.hit && q.format && !found.hit.format.toLowerCase().includes(q.format.toLowerCase());
    if (!q.word) { // no FMS/system word: only an exact name, never a guess
      const same = (s) => [s.name, s.file].some((x) => tokens(x).join(" ") === phrase);
      if (!found.hit || !same(found.hit)) return null;
    }
    const person = q.word && !found.exact && !dept && all.some((s) => rolesOf(s, phrase).length); // a person beats part of a system's name
    if (found.hit && !person && !(dept && found.hit !== full && (q.plural || q.count || q.sort || wrongKind))) return { fn: "system:detail", ...detail(t, found.hit, data, q) };
    if (dept) filters.department = phrase;
    else if (person) filters.person = phrase;
    else if (found.choices) {
      return { fn: "system:choices", text: t.choose(found.choices.map((s) => `- ${s.name} (${s.status})`).join("\n")), suggestions: found.choices.slice(0, 4).map((s) => `${s.name.slice(0, 60)} system status`) };
    } else return null;
  }
  // "pending / worst / score / running" are about running systems unless a status was named
  const overview = !filters.status && !filters.sort && !q.score;
  const r = querySystems(data, { ...filters, status: filters.status || (overview ? "all" : RUNNING) });
  if (r.notFound) return null;
  const more = q.period && (filters.sort || q.score) ? `\n${t.period(data.period)}` : "";
  const withRole = Boolean(filters.person);
  const base = { meta: r.meta, suggestions: SUGGEST.filter((s) => s.toLowerCase() !== question.trim().toLowerCase()) };

  if (filters.sort || (q.score && !filters.status)) {
    const sort = filters.sort || "lowest_score";
    const list = filters.sort ? r.list : r.list.filter(scored).sort((a, b) => a.score - b.score);
    if (!list.length) return { fn: "system:rank", text: t.noRank + more, ...base };
    const field = sort === "most_pending" ? "pending" : sort === "most_late" ? "late" : null;
    const top = list.slice(0, Math.min(q.limit || 5, 10));
    const line = (s, i) => `${i + 1}. ${s.name}: ${field ? n(s[field]) : score(s.score)}${field ? ` (score ${score(s.score)})` : ""}`;
    return { fn: "system:rank", text: `${t.rank[sort]} (${data.period}):\n${top.map(line).join("\n")}${field ? "" : `\n${t.zero}`}${more}`, table: table(q.limit ? list.slice(0, q.limit) : list, withRole), ...base };
  }
  if (overview) {
    const lines = Object.entries(r.counts).map(([s, c]) => `- ${s}: ${c}`).join("\n");
    return { fn: "system:overview", text: t.counts(r.matching, lines) + more, table: table(r.list, withRole), ...base };
  }
  const what = r.meta.filters;
  return { fn: "system:list", text: (r.matching ? t.matching(r.matching, `${r.matching === 1 ? "system" : "systems"} (${what})`) : t.none(what)) + more, table: r.matching ? table(r.list, withRole) : undefined, ...base };
}
