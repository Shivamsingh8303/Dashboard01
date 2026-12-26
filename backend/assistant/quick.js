// Very common questions, answered from the data functions with no AI call.
// Strict on purpose: if any word is not understood, the question goes to Gemini instead.

const words = (s) => new Set(s.split(" "));
const FILL = words("the is are what whats what's s me show tell give of for a an how many much please in my our all total overall count number do we have " +
  "ka ki ke kya hai hain kitna kitne kitni batao bataiye dikhao mujhe kul sabse " +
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
const HINGLISH = words("ka ki ke kya hai hain kitna kitne kitni batao bataiye dikhao mujhe sabse aaj kam zyada jyada baki baaki kaam kharab accha kul vibhag karmchari saransh");

const tokens = (q) => q.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'\s]+/gu, " ").trim().split(/\s+/);
export function language(q) {
  if (/\p{Script=Gujarati}/u.test(q)) return "gu";
  if (/\p{Script=Devanagari}/u.test(q)) return "hi";
  return tokens(q).some((w) => HINGLISH.has(w)) ? "hing" : "en";
}

export function parseQuick(question) {
  const list = tokens(question);
  if (!list[0] || list.length > 12) return null;
  const got = { period: null, topic: null, subject: new Set(), limit: null };
  for (const w of list) {
    const p = PERIOD.find(([, set]) => set.has(w));
    const topic = Object.keys(TOPIC).find((k) => TOPIC[k].has(w));
    const subject = Object.keys(SUBJECT).find((k) => SUBJECT[k].has(w));
    if (p) { if (got.period) return null; got.period = p[0]; }
    else if (topic) { if (got.topic) return null; got.topic = topic; }
    else if (subject) got.subject.add(subject);
    else if (/^\d{1,2}$/.test(w)) { if (got.limit) return null; got.limit = +w; }
    else if (!FILL.has(w)) return null;
  }
  const { topic, subject } = got;
  if (!topic || (subject.has("department") && subject.has("employee"))) return null;
  if (got.limit != null && (topic !== "highest" && topic !== "lowest" || got.limit < 1 || got.limit > 20)) return null;
  const period = got.period ? { period: got.period } : {};
  if (topic === "summary") return subject.has("department") || subject.has("employee") ? null : { fn: "getKpiSummary", args: period, topic };
  if (topic === "pending") return subject.has("score") ? null : { fn: "getPendingItems", args: { ...period, by: subject.has("employee") ? "employee" : "department", limit: 3 }, topic };
  if (subject.has("activities") || !(subject.has("score") || got.limit || subject.has("employee") || subject.has("department"))) return null;
  return { fn: "getTopBottom", args: { ...period, by: subject.has("employee") ? "employee" : "department", order: topic, metric: "score", limit: got.limit || 3 }, topic };
}

const L = {
  en: {
    noData: (p) => `There is no data for ${p}.`,
    summary: (r) => `${r.completed} of ${r.planned} planned activities are completed (${r.completionRate}), and ${r.pending} are pending.\n- Average Score (card): ${r.averageScore}\n- Weighted score: ${r.weightedScore}\n- Employees: ${r.totalEmployees}`,
    pending: (r) => `Total pending activities: ${r.totalPending}.`, most: "Most pending:",
    rank: (r) => `${r.rows[0].name} has the ${r.order} score: ${r.rows[0].score}.`, none: "Nobody with planned work was found.",
    note: "0 is the normal best score; more negative is worse.",
  },
  hi: {
    noData: (p) => `${p} के लिए कोई डेटा नहीं है।`,
    summary: (r) => `${r.planned} में से ${r.completed} काम पूरे हुए (${r.completionRate}) और ${r.pending} बाकी हैं।\n- औसत स्कोर (कार्ड): ${r.averageScore}\n- वेटेड स्कोर: ${r.weightedScore}\n- कर्मचारी: ${r.totalEmployees}`,
    pending: (r) => `कुल ${r.totalPending} काम बाकी हैं।`, most: "सबसे ज्यादा बाकी:",
    rank: (r) => `${r.rows[0].name} का स्कोर सबसे ${r.order === "lowest" ? "कम" : "ज्यादा"} है: ${r.rows[0].score}।`, none: "प्लान किए गए काम वाला कोई रिकॉर्ड नहीं मिला।",
    note: "0 सामान्य रूप से सबसे अच्छा स्कोर है; ज्यादा नेगेटिव मतलब खराब।",
  },
  hing: {
    noData: (p) => `${p} ke liye koi data nahi hai.`,
    summary: (r) => `${r.planned} me se ${r.completed} kaam pure hue (${r.completionRate}) aur ${r.pending} pending hain.\n- Average Score (card): ${r.averageScore}\n- Weighted score: ${r.weightedScore}\n- Employees: ${r.totalEmployees}`,
    pending: (r) => `Total ${r.totalPending} activities pending hain.`, most: "Sabse zyada pending:",
    rank: (r) => `${r.rows[0].name} ka score sabse ${r.order === "lowest" ? "kam" : "zyada"} hai: ${r.rows[0].score}.`, none: "Planned kaam wala koi record nahi mila.",
    note: "0 normal best score hai; zyada negative matlab kharab.",
  },
  gu: {
    noData: (p) => `${p} માટે કોઈ ડેટા નથી.`,
    summary: (r) => `${r.planned} માંથી ${r.completed} કામ પૂરાં થયાં (${r.completionRate}) અને ${r.pending} બાકી છે.\n- સરેરાશ સ્કોર (કાર્ડ): ${r.averageScore}\n- વેઇટેડ સ્કોર: ${r.weightedScore}\n- કર્મચારીઓ: ${r.totalEmployees}`,
    pending: (r) => `કુલ ${r.totalPending} કામ બાકી છે.`, most: "સૌથી વધુ બાકી:",
    rank: (r) => `${r.rows[0].name} નો સ્કોર સૌથી ${r.order === "lowest" ? "ઓછો" : "વધુ"} છે: ${r.rows[0].score}.`, none: "આયોજિત કામવાળો કોઈ રેકોર્ડ મળ્યો નથી.",
    note: "0 સામાન્ય રીતે શ્રેષ્ઠ સ્કોર છે; વધુ નેગેટિવ એટલે ખરાબ.",
  },
};

export function quickAnswer(question, run) {
  const q = parseQuick(question);
  if (!q) return null;
  const result = run(q.fn, q.args), t = L[language(question)];
  if (result.error) return null;
  let text;
  if (result.noData) text = t.noData(result.meta.period);
  else if (q.topic === "summary") text = t.summary(result);
  else if (q.topic === "pending") text = t.pending(result) + (result.rows.length ? `\n${t.most}\n${result.rows.map((r) => `- ${r.name}: ${r.pending}`).join("\n")}` : "");
  else text = result.rows.length ? `${t.rank(result)}\n${result.rows.map((r) => `${r.rank}. ${r.name}: ${r.score}`).join("\n")}\n${t.note}` : t.none;
  return { text, meta: result.meta, fn: q.fn };
}
