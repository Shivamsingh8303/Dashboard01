// POST /assistant/chat -> one JSON object per line, sent as soon as it is ready:
//   {t:"status"} {t:"text",v} {t:"reset"} {t:"done",kind,sources,asOf} {t:"error",code,message}
import { config } from "./config.js";
import { cleanFilters, createFunctions, describeFilters, describePeriod, todayIST } from "./functions.js";
import { quickAnswer } from "./quick.js";
import { askGemini, AiError, systemPrompt } from "./gemini.js";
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

export default function registerAssistantRoutes(app, store, { ai } = {}) {
  const visitorOk = createLimiter(config.perVisitorPerMinute), ipOk = createLimiter(config.perIpPerMinute);
  const daily = { day: "", count: 0 }; // kept in memory: starts again if the server restarts

  app.post("/assistant/chat", async (req, res) => {
    const t0 = performance.now(), since = () => Math.round(performance.now() - t0);
    const log = { functions: [], model: "none", ms: {} };
    const stop = new AbortController();
    res.on("close", () => { if (!res.writableEnded) stop.abort(); });
    res.set({ "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" });
    const send = (o) => { if (!res.writableEnded && !stop.signal.aborted) res.write(JSON.stringify(o) + "\n"); };
    const onText = (v) => { log.ms.firstText ??= since(); send({ t: "text", v }); };

    try {
      const b = req.body && typeof req.body === "object" ? req.body : {};
      const question = typeof b.question === "string" ? b.question.trim() : "";
      if (!question) throw new AiError("bad_input", "Please type a question.");
      if (question.length > config.maxQuestionChars) throw new AiError("bad_input", `Please keep the question under ${config.maxQuestionChars} characters.`);
      log.question = question;
      const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
      const visitor = /^[\w-]{8,64}$/.test(b.visitor) ? b.visitor : ip;
      if (!ipOk(ip) || !visitorOk(visitor)) throw new AiError("rate_limit", "Too many questions right now. Try again in a minute.");
      send({ t: "status" });

      const data = store.get();
      if (!data) throw new AiError("loading", "Data is loading, please wait a few seconds and retry.");
      const now = todayIST();
      const filters = cleanFilters(b.filters);
      const runFn = createFunctions(data, filters, now);
      log.ms.data = 0;
      const run = (name, args) => { const s = performance.now(); try { return runFn(name, args); } finally { log.ms.data += Math.round(performance.now() - s); } };

      const quick = quickAnswer(question, run);
      if (quick) {
        log.functions = [quick.fn];
        onText(quick.text);
        send({ t: "done", kind: "data", sources: [quick.meta], asOf: data.asOf });
        return;
      }

      const today = fmtDate(now);
      if (daily.day !== today) Object.assign(daily, { day: today, count: 0 });
      if (daily.count >= config.aiQuestionsPerDay) throw new AiError("daily_limit", "Today's AI question limit is reached. Common questions like \"Today's summary\" still work.");
      daily.count++;

      const history = (Array.isArray(b.history) ? b.history : []).slice(-config.maxHistory)
        .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.text === "string" && m.text.trim())
        .map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));
      const safe = (s) => s.replace(/[^\p{L}\p{M}\p{N} &#/.,:|()-]/gu, " "); // filter text goes into the prompt
      const prompt = systemPrompt({
        date: today, page: Object.hasOwn(PAGES, b.page) ? PAGES[b.page] : "Dashboard",
        filters: safe(`Period: ${describePeriod(filters.start, filters.end)} | ${describeFilters(filters)}`),
        departments: [...new Set(data.rows.map((r) => r.dept.toUpperCase()))].filter(Boolean).sort(),
      });
      const out = await askGemini({ question, history, prompt, run, signal: stop.signal, onText, onReset: () => { delete log.ms.firstText; send({ t: "reset" }); }, ai });
      Object.assign(log, { functions: out.functions, model: out.model, calls: out.calls });
      const sources = [...new Map(out.results.filter((r) => r.meta).map((r) => [JSON.stringify(r.meta), r.meta])).values()];
      send({ t: "done", kind: sources.length ? "data" : out.functions.length ? "clarify" : "general", sources, asOf: data.asOf });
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
