// POST /assistant/chat -> one JSON object per line, sent as soon as it is ready:
//   {t:"status"} {t:"asked",v,label} {t:"text",v} {t:"reset"} {t:"done",kind,sources,asOf,table,chart,report,suggestions} {t:"error",code,message}
import { config } from "./config.js";
import { fmsAnswer } from "../fms/ask.js";
import { today as fmsToday } from "../fms/stats.js";
import { cleanFilters, createFunctions, describeFilters, describePeriod, todayIST } from "./functions.js";
import { parseQuick, quickAnswer } from "./quick.js";
import { aboutCompany, createScript, holdsScores } from "./script.js";
import { chartFromResult, chartFromTable, withoutChartWords } from "./chart.js";
import { askGemini, AiError, systemPrompt } from "./gemini.js";
import { createSystemsStore, isSystemFunction, runSystemFunction } from "./systems.js";
import { mentionsSystem, systemsAnswer } from "./systemsQuick.js";
import { answerReport, buildReport, dataUpTo, cleanSelection, reportMeta, runReportFunction } from "./report.js";
import { buildMisReport, checklistKey, cleanMisSelection, createMisStore, misAnswer, misMeta, parseMisQuestion, runMisFunction } from "./misChecklist.js";
import { isIndic, toHinglish } from "./hindi.js";
import { calcAnswer, calculate } from "./calc.js";
import { aboutMe, fixSpelling, followUp, isHinglish, nameProblem, plainer, tidy, understood, wantsDetail, wantsFocus, wantsHowTo, wantsWriting } from "./understand.js";
import { fmtDate } from "../kpi.js";

const PAGES = {
  dept: "Department Score", deptTop: "Dept Highest Scorer", deptLow: "Dept Lowest Scorer", emp: "Employee Performance",
  monthly: "Monthly Analytics", yearly: "Yearly Analytics", scores: "Score Summary", board: "Leaderboard",
  form: "Employee Form", survey: "Customer Survey", emails: "Employee Emails", admin: "User Management",
};

export function createLimiter(max, windowMs = 60_000) {
  const hits = new Map();
  return (key, now = Date.now()) => {
    if (hits.size > 5000) for (const [k, v] of hits) if (now - v.at(-1) > windowMs) hits.delete(k);
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) return false;
    recent.push(now); hits.set(key, recent);
    return true;
  };
}

// Says so when the scores come from an old sheet sync, so nobody compares them with today's sheet unknowingly.
export function withSyncAge(sources, asOf, now = Date.now()) {
  const hours = Math.floor((now - Date.parse(asOf)) / 3600_000);
  if (!(hours >= config.staleSyncHours)) return sources;
  const old = `Last sheet sync was ${hours < 48 ? `${hours} hours` : `${Math.floor(hours / 24)} days`} ago; later entries are not included`;
  return sources.map((s) => (s.readAt ? s : { ...s, note: s.note ? `${s.note}. ${old}` : old }));
}

// The AI writes "Aapka sawal: ..." on its first line. It is sent apart, so it is shown above the answer and not read aloud.
const HEADS = ["aapka sawal:", "your question:", "आपका सवाल:", "તમારો સવાલ:"];
export function splitAsked(onAsked, onText) {
  let head = "";
  const flush = () => {
    if (head === null) return;
    const s = head.trimStart(), own = HEADS.find((h) => s.toLowerCase().startsWith(h)), cut = s.indexOf("\n");
    head = null;
    if (!own || cut < 0) { if (s) onText(s); return; }
    onAsked(s.slice(own.length, cut));
    const rest = s.slice(cut).trimStart();
    if (rest) onText(rest);
  };
  return {
    text(v) {
      if (head === null) return onText(v);
      head += v;
      const s = head.trimStart().toLowerCase(), maybe = HEADS.some((h) => h.startsWith(s) || s.startsWith(h));
      if (!maybe || /\n\s*\S/.test(s) || s.length > 600) flush();
    },
    reset() { head = ""; },
    end: flush,
  };
}

// Data sources a person can switch off in the chat (Customize > Connectors).
const CONNECTORS = { scoring: "Scoring data", systems: "System Details (FMS)", ai: "Gemini AI" };
const isOff = (id) => new AiError("connector_off", `The ${CONNECTORS[id]} connector is off. Turn it on in Customize > Connectors.`);

export default function registerAssistantRoutes(app, store, { ai, getSystems = createSystemsStore(), getMis = createMisStore(), getFms = null, guard = (req, res, next) => next() } = {}) { // guard: who may ask; the answers come from everybody's scores
  const visitorOk = createLimiter(config.perVisitorPerMinute), ipOk = createLimiter(config.perIpPerMinute);
  const filterOk = createLimiter(config.reportsPerMinute);
  const script = createScript(store);
  const daily = { day: "", count: 0 }; // kept in memory: starts again if the server restarts

  // The filters inside a report's dashboard.
  app.post("/assistant/report", guard, async (req, res) => {
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    if (!filterOk(ip)) return res.status(429).json({ ok: false, error: "Too many changes right now. Try again in a minute." });
    const reportLang = req.body?.lang === "en" ? "en" : "hing";
    if (req.body?.type === "checklist") {
      const mis = await getMis(checklistKey(req.body)).catch(() => null);
      if (!mis) return res.json({ ok: false, error: "The checklist sheet could not be read right now. Please retry in a minute." });
      const report = buildMisReport(mis, cleanMisSelection(req.body, mis), todayIST(), reportLang);
      return res.json({ ok: true, report, asOf: mis.readAt, sources: [misMeta(report)] });
    }
    const data = store.get();
    if (!data) return res.json({ ok: false, error: "Data is loading, please retry." });
    const report = buildReport(data.rows, cleanSelection(req.body, data.rows), dataUpTo(data.asOf, todayIST()), reportLang);
    res.json({ ok: true, report, asOf: data.asOf, sources: withSyncAge([reportMeta(report)], data.asOf) });
  });

  // Real state of each data source, for the Connectors list.
  app.get("/assistant/connectors", guard, async (req, res) => {
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    if (!filterOk(ip)) return res.status(429).json({ ok: false, error: "Too many requests right now. Try again in a minute." });
    const data = store.get(), sys = await getSystems().catch(() => null);
    res.json({ ok: true, connectors: {
      scoring: data ? { connected: true, count: data.rows.length, asOf: data.asOf } : { connected: false, reason: "Data is loading" },
      systems: sys ? { connected: true, count: sys.systems.length, asOf: sys.readAt } : { connected: false, reason: "The sheet could not be read" },
      ai: ai || process.env.GEMINI_API_KEY ? { connected: true } : { connected: false, reason: "API key is not set on the server" },
    } });
  });

  app.post("/assistant/chat", guard, async (req, res) => {
    const t0 = performance.now(), since = () => Math.round(performance.now() - t0);
    const log = { functions: [], model: "none", ms: {} };
    const stop = new AbortController();
    res.on("close", () => { if (!res.writableEnded) stop.abort(); });
    res.set({ "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" });
    const send = (o) => { if (!res.writableEnded && !stop.signal.aborted) res.write(JSON.stringify(o) + "\n"); };
    const b = req.body && typeof req.body === "object" ? req.body : {};
    const onText = (v) => { log.ms.firstText ??= since(); send({ t: "text", v }); };
    const showAsked = (v) => { v = tidy(isIndic(b.question) ? b.question : v); send({ t: "asked", v, label: isHinglish(v) || isIndic(v) ? "Aapka sawal" : "Your question" }); }; // the question as it was understood

    try {
      const asked = typeof b.question === "string" ? b.question.trim() : "";
      let question = asked;
      if (!question) throw new AiError("bad_input", "Please type a question.");
      if (question.length > config.maxQuestionChars) throw new AiError("bad_input", `Please keep the question under ${config.maxQuestionChars} characters.`);
      log.question = question;
      const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
      const visitor = /^[\w-]{8,64}$/.test(b.visitor) ? b.visitor : ip;
      if (!ipOk(ip) || !visitorOk(visitor)) throw new AiError("rate_limit", "Too many questions right now. Try again in a minute.");
      send({ t: "status" });

      const data = store.get();
      if (!data) throw new AiError("loading", "Data is loading, please wait a few seconds and retry.");
      // Questions in Hindi or Gujarati letters, which is how the mic writes them. The AI still gets the original.
      if (isIndic(asked) && !parseQuick(asked)) log.read = question = toHinglish(asked, [...new Set(data.rows.map((r) => r.name))]);
      const now = todayIST();
      const filters = cleanFilters(b.filters);
      const runFn = createFunctions(data, filters, now);
      log.ms.data = 0;
      const off = new Set((Array.isArray(b.off) ? b.off : []).filter((x) => typeof x === "string" && Object.hasOwn(CONNECTORS, x)));
      if (off.size) log.off = [...off];
      const readSystems = off.has("systems") ? async () => { throw isOff("systems"); } : getSystems;
      const run = (name, args) => { const s = performance.now(); try { return runFn(name, args); } finally { log.ms.data += Math.round(performance.now() - s); } };

      const filtered = describeFilters(filters) !== "none" || Boolean(filters.start || filters.end);
      const hasAi = !off.has("ai") && Boolean(ai || process.env.GEMINI_API_KEY);
      const sendQuick = (question, parsed) => {
        const quick = quickAnswer(question, run, parsed);
        if (!quick) return false;
        log.functions = [quick.fn];
        showAsked(question); onText(quick.text);
        send({ t: "done", kind: "data", sources: withSyncAge([quick.meta], data.asOf), asOf: data.asOf, table: quick.table, chart: quick.chart || undefined });
        return true;
      };

      // Exact readers: they answer only when they understand every word. -> true when the answer was sent
      const answerExactly = async (question) => {
        // 0a. Pending tasks and score inside one checklist.
        const plain = withoutChartWords(question) || question;
        if (parseMisQuestion(plain, now)) {
          if (off.has("systems")) throw isOff("systems");
          let mis;
          try { mis = await misAnswer(plain, getMis, now); } catch (e) { throw new AiError("systems", "The checklist sheet could not be read right now. Please retry in a minute.", e); }
          if (mis) {
            Object.assign(log, { model: "mis", functions: [mis.view || "choice"] });
            showAsked(question); onText(mis.text);
            send(mis.type ? { t: "done", kind: "data", sources: [misMeta(mis)], asOf: mis.readAt, report: mis } : { t: "done", kind: "clarify", sources: [], asOf: data.asOf, suggestions: mis.suggestions });
            return true;
          }
        }

        // 0c. Late work in the FMS sheets themselves, job by job.
        const fms = getFms && !off.has("systems") && /\b(late|overdue|stuck|atk\w+|ruk[ae]|[pf]h?asa|due|aaj)\b/i.test(question) ? fmsAnswer(question, await getFms().catch(() => []), fmsToday(), isHinglish(question)) : null;
        if (fms) {
          Object.assign(log, { model: "fms", functions: ["lateWork"] });
          showAsked(question); onText(fms.text);
          send({ t: "done", kind: fms.meta ? "data" : "script", sources: fms.meta ? [fms.meta] : [], asOf: fms.meta?.readAt || data.asOf, table: fms.table });
          return true;
        }

        // 0b. Systems (FMS, checklists) and how things work. These never depend on the screen filters.
        const aboutSystem = mentionsSystem(question);
        let sys = null;
        try { sys = await systemsAnswer(withoutChartWords(question) || question, readSystems); } catch (e) {
          if (aboutSystem && e.code === "connector_off") throw e;
          log.systems = e.message;
          if (aboutSystem) throw new AiError("systems", "The System Details sheet could not be read right now. Please retry in a minute.", e);
        }
        if (sys) {
          Object.assign(log, { model: "systems", functions: [sys.fn] });
          showAsked(question); onText(sys.text);
          send({ t: "done", kind: sys.meta ? "data" : "script", sources: sys.meta ? [sys.meta] : [], asOf: sys.meta?.readAt || data.asOf, table: sys.table, suggestions: sys.suggestions });
          return true;
        }

        // 1. Performance of a doer, a department or everyone: total, table, reasons, actions, dashboard.
        const report = aboutSystem ? null : answerReport(withoutChartWords(question) || question, data.rows, now, filters, dataUpTo(data.asOf, now));
        if (report && off.has("scoring")) throw isOff("scoring");
        if (report) {
          Object.assign(log, { model: "report", functions: [report.type] });
          showAsked(question); onText(report.text);
          send({ t: "done", kind: "data", sources: withSyncAge([reportMeta(report)], data.asOf), asOf: data.asOf, report });
          return true;
        }

        // 2. Common questions that must follow the screen: no period was named, or a filter is on.
        const common = aboutSystem ? null : parseQuick(question);
        if (common && off.has("scoring")) throw isOff("scoring");
        if (common && !common.late && (filtered || !common.args.period) && sendQuick(question, common)) return true;
        return false;
      };

      const history = (Array.isArray(b.history) ? b.history : []).slice(-config.maxHistory)
        .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.text === "string" && m.text.trim())
        .map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));

      const hing = isHinglish(question);
      const sum = calcAnswer(question, hing);
      if (sum) { log.model = "calc"; showAsked(question); onText(sum); send({ t: "done", kind: "script", sources: [], asOf: data.asOf }); return; }

      // The question as typed comes first, then a follow-up joined to the last question, then with the spelling put right.
      const fixed = fixSpelling(question, data.rows);
      const joined = followUp(fixed, history, data.rows, now);
      // A name that fits several people, or nobody in the scoring list.
      const askWhich = (question) => {
        if (mentionsSystem(question) || off.has("scoring") || wantsWriting(question)) return false;
        const problem = aboutMe(question) ? { me: true, suggestions: [] } : nameProblem(question, data.rows);
        if (!problem || !(problem.me || problem.choices || !hasAi)) return false;
        Object.assign(log, { model: "name", functions: [problem.choices ? "choice" : "missing"] });
        const names = problem.choices || problem.suggestions;
        showAsked(question);
        onText(problem.me ? (hing ? "Chat ko nahi pata aap kaun hain. Apna naam likhiye, jaise \"Khushi ka score\"." : "The chat does not know who you are. Please write your name, for example \"Khushi score\".")
          : problem.choices ? (hing ? `Kaunsa naam: ${names.join(" ya ")}?` : `Which one do you mean: ${names.join(" or ")}?`)
          : (hing ? `"${problem.missing}" naam scoring list me nahi mila, isliye score nahi bata sakta.` : `"${problem.missing}" is not in the scoring list, so there is no score to show.`)
            + (names.length ? (hing ? ` Kya aapka matlab ${names.join(" ya ")} hai?` : ` Did you mean ${names.join(" or ")}?`) : ""));
        send({ t: "done", kind: "clarify", sources: [], asOf: data.asOf, suggestions: names.slice(0, 4).map((n) => `${n} score`) });
        return true;
      };
      if (askWhich(joined || fixed)) return;
      for (const reading of new Set(joined ? [joined] : [question, fixed])) if (await answerExactly(reading)) { if (reading !== asked) log.read = reading; return; }
      if (fixed !== question || joined) log.read = question = joined || fixed;
      const aboutSystem = mentionsSystem(question);

      // "Which department needs attention first, and why": the department report holds the reasons and actions.
      if (!aboutSystem && wantsFocus(question) && !wantsWriting(question) && !off.has("scoring")) {
        const report = answerReport(hing ? "department wise score is mahine batao" : "department wise score this month", data.rows, now, filters, dataUpTo(data.asOf, now));
        if (report) {
          Object.assign(log, { model: "report", functions: ["focus"] });
          const worst = run("getTopBottom", { by: "department", order: "lowest", metric: "score", period: "this_month", limit: 3 }).rows || [];
          const line = (d) => (hing ? `${d.name}: score ${d.score}, ${d.planned} me se ${d.pending} pending aur ${d.late} late` : `${d.name}: score ${d.score}, ${d.pending} pending and ${d.late} late out of ${d.planned}`);
          if (worst.length) report.text = `${hing ? `Sabse pehle ${worst[0].name} par dhyan dein, is mahine iska score sabse kam hai.` : `Start with ${worst[0].name}: it has the lowest score this month.`}\n${worst.map((d) => `- ${line(d)}`).join("\n")}\n\n${report.text}`;
          showAsked(question); onText(report.text);
          send({ t: "done", kind: "data", sources: withSyncAge([reportMeta(report)], data.asOf), asOf: data.asOf, report });
          return;
        }
      }

      const common = aboutSystem ? null : parseQuick(question);

      // 3. Ready-made answers. null means they are not sure.
      const name = typeof b.name === "string" ? b.name.replace(/[^\p{L}\p{M} .'-]/gu, "").trim().slice(0, 40) : ""; // for greetings only
      const simple = plainer(withoutChartWords(question) || question);
      const notForScript = !simple || wantsHowTo(question) || (wantsWriting(question) && !/\b(reminder|draft)\b/i.test(question));
      let ready = notForScript ? null : await script(simple, { name, hasAi });
      // Those answers know people and departments only, so they would misread a question about a system.
      // Only "how do I raise a request" is safe there.
      if (aboutSystem && (ready?.table || !/\b(requests?|correction|tickets?)\b/i.test(question))) ready = null;
      if (common && ready?.intent === "not_found") ready = null; // "today's summary": already understood below
      // It picks an answer from a few words, so it may miss the point. With the AI there, it only keeps what it fully read.
      if (ready && hasAi && !understood(question, data.rows) && (!aboutCompany(ready.intent) || wantsDetail(question))) ready = null;
      if (ready && off.has("scoring") && holdsScores(ready.intent)) throw isOff("scoring");
      if (ready) {
        Object.assign(log, { model: "script", functions: [ready.intent] });
        showAsked(question); onText(ready.text);
        const sources = ready.table ? [{ source: "Scoring data", period: "as written in the answer", filters: filtered ? "screen filters not used" : "none" }] : [];
        send({ t: "done", kind: ready.table ? "data" : "script", sources: withSyncAge(sources, data.asOf), asOf: data.asOf, table: ready.table, chart: chartFromTable(ready.table, ready.intent) || undefined, suggestions: ready.suggestions });
        return;
      }
      if (common && sendQuick(question, common)) return;

      // 4. Everything else goes to the AI.
      if (off.has("ai")) throw isOff("ai");
      showAsked(question); // replaced when the AI writes its own reading
      if (!hasAi) throw new AiError("no_key", hing ? "Is sawal ka jawab AI se hi ban sakta hai, aur AI abhi server par set nahi hai. Score, pending, department, FMS aur checklist ke sawal chalte hain." : "This question needs the AI, and it is not set up on the server yet. Questions about scores, pending work, departments, FMS and checklists still work.");

      const today = fmtDate(now);
      if (daily.day !== today) Object.assign(daily, { day: today, count: 0 });
      if (daily.count >= config.aiQuestionsPerDay) throw new AiError("daily_limit", "Today's AI question limit is reached. Common questions like \"Today's summary\" still work.");
      daily.count++;

      const safe = (s) => s.replace(/[^\p{L}\p{M}\p{N} &#/.,:|()-]/gu, " "); // filter text goes into the prompt
      const prompt = systemPrompt({
        date: today, page: Object.hasOwn(PAGES, b.page) ? PAGES[b.page] : "Dashboard",
        filters: safe(`Period: ${describePeriod(filters.start, filters.end)} | ${describeFilters(filters)}`),
        departments: [...new Set(data.rows.map((r) => r.dept.toUpperCase()))].filter(Boolean).sort(),
      });
      let shown; // the dashboard for the last report the AI asked for
      const runAny = async (n, a) => {
        if (n === "calculate") return calculate(a?.expression);
        const from = isSystemFunction(n) || n === "getMisChecklist" ? "systems" : "scoring";
        if (off.has(from) && n !== "getGuide" && n !== "getFmsProcess") return { error: isOff(from).message };
        if (isSystemFunction(n)) return runSystemFunction(readSystems, n, a);
        if (n === "getMisChecklist") { const x = await runMisFunction(getMis, a, now); shown = x.report ?? shown; return x.result; }
        if (n !== "getPerformanceReport") return run(n, a);
        const x = runReportFunction(data.rows, a, dataUpTo(data.asOf, now), filters);
        shown = x.report ?? shown;
        return x.result;
      };
      const say = splitAsked(showAsked, onText);
      const reading = question === asked ? "" : `\n(Typed as above. It may mean: "${question}")`;
      const out = await askGemini({ question: asked + reading, history, prompt, run: runAny, signal: stop.signal, onText: say.text, onReset: () => { delete log.ms.firstText; say.reset(); send({ t: "reset" }); }, ai });
      say.end();
      Object.assign(log, { functions: out.functions, model: out.model, calls: out.calls });
      const sources = [...new Map(out.results.filter((r) => r.meta).map((r) => [JSON.stringify(r.meta), r.meta])).values()];
      send({ t: "done", kind: sources.length ? "data" : out.functions.length ? "clarify" : "general", sources: withSyncAge(sources, data.asOf), asOf: (sources.length && sources.every((s) => s.readAt)) ? sources[0].readAt : data.asOf, report: shown, chart: shown ? undefined : out.results.map((r, i) => chartFromResult(out.functions[i], r)).find(Boolean) });
    } catch (e) {
      if (stop.signal.aborted) log.stopped = true;
      else {
        const known = e instanceof AiError;
        log.error = known ? `${e.code}${e.cause ? `: ${e.cause.message}` : ""}` : e.message;
        send({ t: "error", code: known ? e.code : "server", message: known ? e.message : "Something went wrong. Please retry." });
      }
    } finally {
      log.ms.total = since();
      const key = process.env.GEMINI_API_KEY;
      const line = JSON.stringify(log);
      console.log("[assistant]", key ? line.replaceAll(key, "<key>") : line);
      res.end();
    }
  });
}
