// Very common questions, answered from the data functions with no AI call.
// Strict on purpose: if any word is not understood, the question goes to Gemini instead.
import { chartFromResult, trendTable } from "./chart.js";

const words = (s) => new Set(s.split(" "));
const FILL = words("the is are what whats what's s me show tell give of for a an how many much please in my our all total overall count number do we have " +
  "wala wale wali ka ki ke kya hai hain kitna kitne kitni batao bataiye dikhao mujhe kul sabse " +
  "का की के क्या है हैं कितना कितने कितनी बताओ बताइए दिखाओ मुझे कुल सबसे " +
  "નું ની નો ના શું છે કેટલા કેટલી કેટલું બતાવો જણાવો મને કુલ સૌથી");
const PERIOD = [
  ["today", words("today todays today's aaj आज આજે આજનું આજનો આજની આજના")],
  ["yesterday", words("yesterday yesterday's yesterdays")], // Hindi "kal" can also mean tomorrow, so it goes to Gemini
];
const TOPIC = {
  summary: words("summary saransh सारांश સારાંશ"),
  pending: words("pending baki baaki पेंडिंग बाकी પેન્ડિંગ બાકી"),
  lowest: words("lowest worst kam kharab कम खराब ઓછો ઓછું ખરાબ"),
  highest: words("highest best top zyada jyada accha ज्यादा अच्छा વધુ સારો"),
};
const SUBJECT = {
  score: words("score scores scorer scorers performer performers performance स्कोर સ્કોર"),
  department: words("department departments dept depts vibhag विभाग વિભાગ"),
  employee: words("employee employees people person doer doers karmchari कर्मचारी કર્મચારી"),
  activities: words("activities activity work tasks task kaam काम કામ"),
};
const CHART = words("chart charts graph graphs चार्ट ग्राफ ચાર્ટ ગ્રાફ");
const TREND = words("trend trends ट्रेंड ટ્રેન્ડ");
const WISE = words("wise war by हिसाब से वार મુજબ પ્રમાણે વાર");
const BY = {
  month: words("month monthly months monthwise mahina mahine महीना महीने मासिक મહિના મહિને માસિક"),
  year: words("year yearly years yearwise saal साल वार्षिक વર્ષ વાર્ષિક"),
};
const HINGLISH = words("mahina mahine saal ka ki ke kya hai hain kitna kitne kitni batao bataiye dikhao mujhe sabse aaj kam zyada jyada baki baaki kaam kharab accha kul vibhag karmchari saransh");

const tokens = (q) => q.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'\s]+/gu, " ").trim().split(/\s+/);
export function language(q) {
  if (/\p{Script=Gujarati}/u.test(q)) return "gu";
  if (/\p{Script=Devanagari}/u.test(q)) return "hi";
  return tokens(q).some((w) => HINGLISH.has(w)) ? "hing" : "en";
}

export function parseQuick(question) {
  const list = tokens(question);
  if (!list[0] || list.length > 12) return null;
  const got = { period: null, topic: null, subject: new Set(), limit: null, chart: false, trend: false, wise: false, by: null, name: [] };
  for (const w of list) {
    const p = PERIOD.find(([, set]) => set.has(w));
    const topic = Object.keys(TOPIC).find((k) => TOPIC[k].has(w));
    const subject = Object.keys(SUBJECT).find((k) => SUBJECT[k].has(w));
    if (p) { if (got.period) return null; got.period = p[0]; }
    else if (topic) { if (got.topic) return null; got.topic = topic; }
    else if (subject) got.subject.add(subject);
    else if (/^\d{1,2}$/.test(w)) { if (got.limit) return null; got.limit = +w; }
    else if (CHART.has(w)) got.chart = true;
    else if (TREND.has(w)) got.trend = true;
    else if (WISE.has(w)) got.wise = true;
    else if (BY.month.has(w) || BY.year.has(w)) { if (got.by) return null; got.by = BY.month.has(w) ? "month" : "year"; }
    else if (!FILL.has(w)) got.name.push(w);
  }
  // Score over time, for everyone or for one name. A name that is not found is left to the other answers.
  if (got.trend || (got.by && (got.chart || got.wise || list.some((w) => /wise$/.test(w))))) {
    if (got.topic || got.period || got.limit || got.subject.has("activities") || got.name.some((w) => w.length < 2)) return null;
    return { fn: "getTrend", args: { by: got.by || "month" }, topic: "trend", name: got.name.join(" ") };
  }
  if (got.name.length || got.by || (got.wise && !got.chart)) return null;
  // "department score chart": a ranking, used only when the ready-made answers do not have it
  const ranking = !got.topic && got.chart && got.subject.size > 0 && !got.subject.has("activities");
  if (ranking) got.topic = "highest";
  const { topic, subject } = got;
  if (!topic || (subject.has("department") && subject.has("employee"))) return null;
  if (got.limit != null && (topic !== "highest" && topic !== "lowest" || got.limit < 1 || got.limit > 20)) return null;
  const period = got.period ? { period: got.period } : {};
  if (topic === "summary") return subject.has("department") || subject.has("employee") ? null : { fn: "getKpiSummary", args: period, topic };
  if (topic === "pending") return subject.has("score") ? null : { fn: "getPendingItems", args: { ...period, by: subject.has("employee") ? "employee" : "department", limit: got.chart ? 10 : 3 }, topic, show: 3 };
  if (subject.has("activities") || !(subject.has("score") || got.limit || subject.has("employee") || subject.has("department"))) return null;
  return { fn: "getTopBottom", args: { ...period, by: subject.has("employee") ? "employee" : "department", order: topic, metric: "score", limit: got.limit || (got.chart ? 10 : 3) }, topic, show: got.limit || 3, late: ranking };
}

const L = {
  en: {
    noData: (p) => `There is no data for ${p}.`,
    summary: (r) => `${r.completed} of ${r.planned} planned activities are completed (${r.completionRate}), and ${r.pending} are pending.\n- Average Score (card): ${r.averageScore}\n- Weighted score: ${r.weightedScore}\n- Employees: ${r.totalEmployees}`,
    pending: (r) => `Total pending activities: ${r.totalPending}.`, most: "Most pending:",
    rank: (r) => `${r.rows[0].name} has the ${r.order} score: ${r.rows[0].score}.`, none: "Nobody with planned work was found.",
    trend: (r) => `Weighted score for ${r.period}: ${r.score}.`, before: (r) => `For ${r.period} it was ${r.score}.`, best: "Best", worst: "Lowest",
    note: "0 is the normal best score; more negative is worse.",
  },
  hi: {
    noData: (p) => `${p} के लिए कोई डेटा नहीं है।`,
    summary: (r) => `${r.planned} में से ${r.completed} काम पूरे हुए (${r.completionRate}) और ${r.pending} बाकी हैं।\n- औसत स्कोर (कार्ड): ${r.averageScore}\n- वेटेड स्कोर: ${r.weightedScore}\n- कर्मचारी: ${r.totalEmployees}`,
    pending: (r) => `कुल ${r.totalPending} काम बाकी हैं।`, most: "सबसे ज्यादा बाकी:",
    rank: (r) => `${r.rows[0].name} का स्कोर सबसे ${r.order === "lowest" ? "कम" : "ज्यादा"} है: ${r.rows[0].score}।`, none: "प्लान किए गए काम वाला कोई रिकॉर्ड नहीं मिला।",
    trend: (r) => `${r.period} का वेटेड स्कोर ${r.score} है।`, before: (r) => `${r.period} में ${r.score} था।`, best: "सबसे अच्छा", worst: "सबसे कम",
    note: "0 सामान्य रूप से सबसे अच्छा स्कोर है; ज्यादा नेगेटिव मतलब खराब।",
  },
  hing: {
    noData: (p) => `${p} ke liye koi data nahi hai.`,
    summary: (r) => `${r.planned} me se ${r.completed} kaam pure hue (${r.completionRate}) aur ${r.pending} pending hain.\n- Average Score (card): ${r.averageScore}\n- Weighted score: ${r.weightedScore}\n- Employees: ${r.totalEmployees}`,
    pending: (r) => `Total ${r.totalPending} activities pending hain.`, most: "Sabse zyada pending:",
    rank: (r) => `${r.rows[0].name} ka score sabse ${r.order === "lowest" ? "kam" : "zyada"} hai: ${r.rows[0].score}.`, none: "Planned kaam wala koi record nahi mila.",
    trend: (r) => `${r.period} ka weighted score ${r.score} hai.`, before: (r) => `${r.period} me ${r.score} tha.`, best: "Sabse accha", worst: "Sabse kam",
    note: "0 normal best score hai; zyada negative matlab kharab.",
  },
  gu: {
    noData: (p) => `${p} માટે કોઈ ડેટા નથી.`,
    summary: (r) => `${r.planned} માંથી ${r.completed} કામ પૂરાં થયાં (${r.completionRate}) અને ${r.pending} બાકી છે.\n- સરેરાશ સ્કોર (કાર્ડ): ${r.averageScore}\n- વેઇટેડ સ્કોર: ${r.weightedScore}\n- કર્મચારીઓ: ${r.totalEmployees}`,
    pending: (r) => `કુલ ${r.totalPending} કામ બાકી છે.`, most: "સૌથી વધુ બાકી:",
    rank: (r) => `${r.rows[0].name} નો સ્કોર સૌથી ${r.order === "lowest" ? "ઓછો" : "વધુ"} છે: ${r.rows[0].score}.`, none: "આયોજિત કામવાળો કોઈ રેકોર્ડ મળ્યો નથી.",
    trend: (r) => `${r.period} નો વેઇટેડ સ્કોર ${r.score} છે.`, before: (r) => `${r.period} માં ${r.score} હતો.`, best: "સૌથી સારો", worst: "સૌથી ઓછો",
    note: "0 સામાન્ય રીતે શ્રેષ્ઠ સ્કોર છે; વધુ નેગેટિવ એટલે ખરાબ.",
  },
};

function trendText(t, { rows }) {
  const now = rows.at(-1), before = rows.at(-2), sorted = [...rows].sort((a, b) => b.score - a.score);
  return [t.trend(now), before && t.before(before), rows.length > 2 && `- ${t.best}: ${sorted[0].period} (${sorted[0].score})\n- ${t.worst}: ${sorted.at(-1).period} (${sorted.at(-1).score})`, t.note].filter(Boolean).join("\n");
}

export function quickAnswer(question, run, q = parseQuick(question)) {
  if (!q) return null;
  const t = L[language(question)];
  let result = run(q.fn, q.name ? { ...q.args, department: q.name } : q.args);
  if (q.name && result.notFound) result = run(q.fn, { ...q.args, employee: q.name });
  if (result.error || result.notFound || result.needChoice) return null;
  let text;
  if (result.noData) text = t.noData(result.meta.period);
  else if (q.topic === "summary") text = t.summary(result);
  else if (q.topic === "trend") text = result.rows.length ? trendText(t, result) : t.none;
  else if (q.topic === "pending") text = t.pending(result) + (result.rows.length ? `\n${t.most}\n${result.rows.slice(0, q.show).map((r) => `- ${r.name}: ${r.pending}`).join("\n")}` : "");
  else text = result.rows.length ? `${t.rank(result)}\n${result.rows.slice(0, q.show).map((r) => `${r.rank}. ${r.name}: ${r.score}`).join("\n")}\n${t.note}` : t.none;
  return { text, meta: result.meta, fn: q.fn, chart: chartFromResult(q.fn, result), table: q.topic === "trend" && result.rows?.length ? trendTable(result) : undefined };
}
