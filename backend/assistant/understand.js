// Makes sense of questions typed in a hurry: wrong spellings, short forms, and follow-ups like "aur uska?".
// Names, numbers, dates and codes are never changed. The first reading of a question is always the text as typed.
import { matchName } from "./functions.js";
import { soundsLike } from "./hindi.js";
import { PROCESSES } from "./fmsProcess.js";
import { parseReport, reportLang } from "./report.js";

const set = (s) => new Set(s.split(/\s+/));
const TOPIC = set("score scoring performance report pending late trend baki baaki overdue summary dashboard");
const MONTHS = "january february march april may june july august september october november december";
const PERIOD = set(`${MONTHS} jan feb mar apr jun jul aug sep sept oct nov dec today yesterday aaj kal month year week mahina mahine saal hafta hafte this last current previous pichle pichla pichhle is`);
const FILL = set("ka ki ke ko kya hai hain ho tha thi the me mein mai se par pe aur and or ya to bhi batao bataiye bata do dikhao dikhaiye mujhe hum hame humein mera apna kitna kitne kitni kul kiska kiski kiske kis kisne kaun kaunsa kaunse kaunsi konsa konse kon kab kahan kaise kaisa kaisi kyu kyun kyon wala wale wali sab sabhi sabse zyada jyada kam accha achha kharab raha rahe rahi hua hui hue gaya abhi tak total all of for in on by at with a an i my me show tell give please what whats which who whose how many much why when where was were are does did has have most more top best worst highest lowest");
// Every word we know.
const TARGETS = new Set([...TOPIC, ...PERIOD, ...FILL, ...set("department departments employee employees doer doers checklist checklists system systems stage stages step steps formula complete completed completion planned planning activity activities compare comparison monthly yearly weekly wise reason difference meaning matlab hisaab company dyeing printing finishing overdue performer ranking ranked delay request requests improve percentage details status running overall")]);
// Words a misspelt word may be changed to. No small words, or a name like Mohit would turn into "most".
const FIXES = [...new Set([...TOPIC, ...PERIOD, ...set("department departments employee employees checklist checklists system systems stages formula complete completed completion planned activity activities compare comparison monthly yearly weekly difference performer ranking improve percentage details batao bataiye dikhao mujhe kitna kitne kitni kiska kiski kiske kaunsa sabse zyada jyada kharab achha highest lowest please")])].filter((w) => w.length > 3);
// Real words that look like one of the words above. They are left as typed.
const REAL = set("store stores later lost least past mail male make made mark many money more note notes paid part parts party pass past plan plans plant planner person people port post rate rates real rest role sale same save scope share shore short some sore spare stay step stop take talk task tasks team test than that them then there they time times trade train tread tree true used user very want wash week wait went were will wish word words work working worker year your yarn silk mill mills late list lists line link load look love like life live left less last sheet shift shirt show slow snow soon speed sport staff stock story study style such sum sure surat fabric cloth colour color machine master boiler quality order orders customer payment invoice salary leave holiday today write reply letter message email kaam kaun khatam jaldi likh likho liye karo karna karne kare dena lena chahiye chaiye dhyan pehle baad samjhao explain hota hoti hote help hello thanks good morning evening night welcome name naam data date days day number count find final first form forms from full green yellow red block kept keep kind need next once only open other over");
const ALIAS = {
  h: "hai", hy: "hai", he: "hai", hn: "hain", k: "ke", kr: "kar", krna: "karna", krne: "karne", kro: "karo", bta: "bata", btao: "batao", btaiye: "bataiye", btado: "batao", bto: "batao", dikao: "dikhao",
  sbse: "sabse", sabsee: "sabse", sb: "sab", jyda: "jyada", jada: "jyada", zada: "zyada", ziyada: "zyada", km: "kam", kitan: "kitna", ktna: "kitna", kitn: "kitna", kiskaa: "kiska", kyo: "kyu", kiu: "kyu", q: "kyu",
  mhine: "mahine", mahne: "mahine", mahene: "mahine", mhina: "mahina", mnth: "month", pichl: "pichle", pechle: "pichle", dept: "department", deptt: "department", dpt: "department", deparment: "department", emp: "employee",
  scr: "score", skor: "score", scour: "score", pend: "pending", pnding: "pending", penidng: "pending", chklist: "checklist", chekclist: "checklist", chk: "checklist", rprt: "report", perfomance: "performance", performence: "performance", wse: "wise", vise: "wise",
  mujhko: "mujhe", muje: "mujhe", mje: "mujhe", plz: "please", pls: "please", nd: "and", wht: "what", whch: "which", hw: "how", tody: "today", yestarday: "yesterday",
};

// Changes counted as one: a letter added, missing, wrong, or two neighbours swapped.
function apart(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

const latin = (s) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);
const SYSTEM_WORDS = new Set(PROCESSES.flatMap((p) => latin(`${p.name} ${p.say}`)));
const cache = new WeakMap(); // one list of name parts per loaded data
export function nameParts(rows) {
  if (!cache.has(rows)) cache.set(rows, new Set(rows.flatMap((r) => [r.name, r.dept]).filter((x, i, a) => a.indexOf(x, Math.max(0, i - 2)) === i).flatMap(latin)));
  return cache.get(rows);
}
const known = (w, parts) => TARGETS.has(w) || REAL.has(w) || SYSTEM_WORDS.has(w) || parts.has(w);

export function fixSpelling(question, rows) {
  const parts = nameParts(rows), depts = new Set(rows.map((r) => r.dept));
  const people = new Set([...new Set(rows.map((r) => r.name))].flatMap(latin)), targets = new Set([...FIXES, ...[...depts].flatMap(latin).filter((w) => w.length > 4)]);
  const one = (word) => {
    const w = word.toLowerCase();
    if (known(w, parts)) return word;
    if (Object.hasOwn(ALIAS, w)) return ALIAS[w];
    if (w.length < 4) return word;
    const limit = w.length < 7 ? 1 : 2;
    if ([...people].some((p) => p.length > 2 && (p.startsWith(w) || apart(w, p) <= 1))) return word; // most likely a person
    let best = limit + 1, hits = [];
    for (const t of targets) {
      if (t[0] !== w[0] || Math.abs(t.length - w.length) > limit) continue;
      const d = apart(w, t);
      if (d < best) { best = d; hits = [t]; } else if (d === best) hits.push(t);
    }
    return hits.length === 1 ? hits[0] : word; // two possible words: leave it, do not guess
  };
  // Letters only: anything joined to a digit, @, / or . (dates, IDs, formulas, emails) is not touched.
  return question.replace(/\bcheck\s+list(s?)\b/gi, "checklist$1").split(/(\s+)/).map((piece) => {
    const m = /^([("']*)([A-Za-z]+)([)"'?!,.;:]*)$/.exec(piece);
    return m ? m[1] + one(m[2]) + m[3] : piece;
  }).join("");
}

export const tidy = (q) => { const s = q.replace(/\s+/g, " ").trim(); return s.charAt(0).toUpperCase() + s.slice(1); };

const PRONOUN = set("uska uski uske iska iski iske unka unki unke inka inke usne his her their its him she he they usko isko wo woh");
const LEAD = /^(?:aur|and|or|phir|fir|then|ok|okay|accha|achha|what about|how about)\s+/i;
// The parts of a short question. rest holds the words that are not understood, in order.
export function split(question) {
  const out = { topic: [], period: [], rest: [], pronoun: false };
  for (const w of question.toLowerCase().replace(/'s\b/g, "").replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ").trim().split(/\s+/)) {
    if (PRONOUN.has(w)) out.pronoun = true;
    else if (TOPIC.has(w)) out.topic.push(w);
    else if (PERIOD.has(w) || /^20\d\d$/.test(w)) out.period.push(w);
    else if (/^(kyu|kyun|kyon|why)$/.test(w)) out.topic.push("kyu");
    else if (w && !FILL.has(w)) out.rest.push(w);
  }
  return out;
}
const labelOf = (words, rows, now) => {
  if (!words.length) return "";
  const sel = parseReport(`${words.join(" ")} score`, rows, now);
  return sel?.length === 1 ? sel[0].doer || sel[0].dept || "" : "";
};

/** "aur uska pichle mahine ka?" after "Jayesh ka score" -> "Jayesh ka score pichle mahine batao". null when it is not a follow-up. */
export function followUp(question, history, rows, now) {
  const before = history.filter((m) => m.role === "user").at(-1)?.text;
  if (!before) return null;
  const lead = LEAD.test(question.trim()), cur = split(question.trim().replace(LEAD, ""));
  if (!lead && !cur.pronoun) return null;
  const subject = labelOf(cur.rest, rows, now);
  if (cur.rest.length && !subject) return null; // something new: the AI reads the whole chat
  if (!subject && !cur.topic.length && !cur.period.length) return null;
  const old = split(before), who = subject || labelOf(old.rest, rows, now);
  if (!who) return null;
  const topic = (cur.topic.length ? cur.topic : old.topic).join(" ") || "score", period = (cur.period.length ? cur.period : old.period).join(" ");
  const hing = reportLang(question) === "hing" || reportLang(before) === "hing" || cur.pronoun && /\b[ui]s/i.test(question);
  return hing ? `${who} ka ${topic} ${period} batao`.replace(/\s+/g, " ") : `${who} ${topic} ${period}`.trim();
}

/** A score question about a name that fits several people, or nobody. -> { choices } | { missing, suggestions } | null */
export function nameProblem(question, rows) {
  const q = split(question);
  if (!q.topic.length || !q.rest.length || q.rest.length > 3 || q.rest.some((w) => TARGETS.has(w) || REAL.has(w) || SYSTEM_WORDS.has(w) || /\d/.test(w))) return null;
  const people = [...new Set(rows.map((r) => r.name))], depts = [...new Set(rows.map((r) => r.dept))], name = q.rest.join(" ");
  const m = matchName(name, people);
  if (m.choices && !depts.some((d) => d.toLowerCase() === name)) return { topic: q.topic[0], choices: m.choices }; // "Manish" is two doers and a department
  if (m.hit || m.choices || matchName(name, depts).hit || (q.rest.length === 1 && soundsLike(name, people))) return null;
  if (!new RegExp(`\\b${name}(?:'s|\\s+(?:ka|ki|ke|${[...TOPIC].join("|")}))\\b`, "i").test(question)) return null; // not used like a name
  return { missing: tidy(name), suggestions: m.suggestions };
}

/** True when every word is one we know, so a ready-made answer cannot have missed half of the question. */
export const understood = (question, rows) => {
  const parts = nameParts(rows);
  return question.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ").trim().split(/\s+/).every((w) => /\d/.test(w) || TARGETS.has(w) || parts.has(w) || SYSTEM_WORDS.has(w) || READY.has(w));
};
const READY = set("hi hello hey hii namaste good morning afternoon evening night thanks thank you ok okay bye help updated update sync fresh date time day tasks task kaam work people list reminder draft praise team members rank days week formula kaise calculate nikalta banta hota ready average weighted point points minus late ontime time done open green red yellow light");

// Something to be written or made, which a ready-made list cannot answer.
export const wantsWriting = (q) => /\b(write|compose|likh|likho|likhna|likhkar|translate|anuvad|rewrite)\b/i.test(q) || /\b(mail|email|letter|message|notice)\b.*\b(bana|banao|banado|de do|taiyar|draft)\b/i.test(q);
export const wantsFocus = (q) => /\b(dhyan|focus|priority|attention|concentrate)\b/i.test(q) && /\b(department|departments|team|kis|kisko|where|kahan|which|what|kaun|sabse)\b/i.test(q);

const HINGLISH = /\b(ka|ki|ke|ko|kya|hai|hain|kyu|kyun|kis|kiska|kiski|kiske|kisko|kaun|kab|kahan|kaise|kaisa|kitna|kitne|kitni|sabse|batao|bataiye|dikhao|mera|meri|mujhe|aur|aaj|kal|kaam|mahine|mahina|pichle|hafte|saal|karo|karna|dena|chahiye|likho|likh|nahi|mein|pe|hoga|tha|raha)\b/i;
export const isHinglish = (q) => HINGLISH.test(q);

// Work a ready-made answer would misread because it only sees words like "excel".
export const wantsHowTo = (q) => /\b([vhx]lookup|pivot|macro|countif|sumif|python|javascript|code)\b/i.test(q);
export const wantsDetail = (q) => /\b(samjhao|samjha|samjhaiye|explain|vistar|detail me|in detail)\b/i.test(q);
export const aboutMe = (q) => /\b(my|mera|meri|mere)\b/i.test(q) && split(q).topic.length > 0 && !split(q).rest.length;

/** Says the same question in the words the ready-made answers know: "sabse zyada pending kiska hai is mahine" -> "pending list is mahine". null: they have no such list. */
export function plainer(question) {
  const q = question.toLowerCase().replace(/(^|\s)(?<!\b(?:is|this|last|pichle|pichla|pichhle)\s)(hafte|hafta)\b/g, "$1is $2"), cur = split(q);
  if (cur.rest.length || !/\b(sabse|kiska|kiski|kiske|kaun|who|whose|most|worst|lowest|highest|best)\b/.test(q)) return q === question.toLowerCase() ? question : q;
  const low = /\b(kam|kharab|worst|lowest)\b/.test(q), high = /\b(zyada|jyada|most|highest|best|accha|achha|top)\b/.test(q), period = cur.period.join(" ");
  const has = (...w) => w.some((x) => cur.topic.includes(x)), hing = reportLang(question) === "hing" ? " batao" : "";
  if (low && has("pending", "baki", "baaki", "overdue", "late")) return null;
  const list = has("pending", "baki", "baaki", "overdue") ? "pending list" : has("late") ? "late list" : has("score", "performance") && (low ? "bottom 10" : high && "top 10");
  return list ? `${list} ${period}${hing}`.replace(/\s+/g, " ").trim() : question;
}
