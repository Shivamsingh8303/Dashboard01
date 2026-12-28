import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import { normalizeRow } from "../kpi.js";
import { fixSpelling, followUp, nameProblem, plainer, understood } from "../assistant/understand.js";
import { calcAnswer, calculate } from "../assistant/calc.js";
import registerAssistantRoutes, { splitAsked } from "../assistant/route.js";
import { parseReport } from "../assistant/report.js";
import { todayIST } from "../assistant/functions.js";
import { fmtDate } from "../kpi.js";

console.log = () => {}; console.error = () => {};
const now = todayIST(), today = fmtDate(now);
const row = (name, dept, planned, onTime, late, pending) => normalizeRow({ date: today, name, dept, planned, actual: onTime + late, onTime, late, pending, score: -10, active: "Active", monthYear: today.slice(3), year: today.slice(6) }, 0);
const rows = [row("Kalpesh Master", "KALPESH MASTER", 10, 10, 0, 0), row("Jayesh_61", "QC", 10, 6, 2, 2), row("Khushi", "MIS", 10, 9, 1, 0), row("Manish_157", "QC", 10, 5, 0, 5), row("Manish Master", "MANISH MASTER", 10, 5, 5, 0), row("Gita", "C STORE", 10, 1, 1, 8)];

test("spelling is put right, names and codes are not touched", () => {
  for (const [q, want] of [
    ["sbse jyda pendng kiska h", "sabse jyada pending kiska hai"], ["depatment wise scor btao", "department wise score batao"], ["hr cheklist me kitna pendig h", "hr checklist me kitna pending hai"],
    ["c stor ka scor", "c store ka score"], ["Mohit ka score", "Mohit ka score"], ["kushi ka scor 12/12/2026", "kushi ka score 12/12/2026"], ["R-1024 =SUM(A1:B2) QC2 pls", "R-1024 =SUM(A1:B2) QC2 please"], ["store ka stock", "store ka stock"],
  ]) assert.equal(fixSpelling(q, rows), want);
});
test("follow-ups use the last question", () => {
  const h = (text) => [{ role: "user", text }, { role: "assistant", text: "ok" }];
  assert.equal(followUp("aur uska pichle mahine ka?", h("Jayesh ka score"), rows, now), "Jayesh_61 ka score pichle mahine batao");
  assert.equal(followUp("aur khushi ka?", h("Jayesh ka pending november"), rows, now), "Khushi ka pending november batao");
  assert.equal(followUp("and last month?", h("Jayesh score"), rows, now), "Jayesh_61 score last month");
  assert.equal(followUp("Khushi ka score", h("Jayesh ka score"), rows, now), null);
  assert.equal(followUp("aur uska ghar kahan hai", h("Jayesh ka score"), rows, now), null);
  assert.equal(followUp("aur uska?", [], rows, now), null);
});
test("a name that fits several, or nobody", () => {
  assert.deepEqual(nameProblem("manish ka score", rows).choices, ["Manish_157", "Manish Master"]);
  assert.equal(nameProblem("mohit ka score", rows).missing, "Mohit");
  for (const q of ["jayesh ka score", "qc ka score", "store ka stock kitna hai", "score formula"]) assert.equal(nameProblem(q, rows), null, q);
});
test("kal is a day, not Kalpesh", () => { assert.equal(parseReport("kal ka report", rows, now), null); assert.equal(parseReport("kalpesh ka report", rows, now)[0].doer, "Kalpesh Master"); });
test("rankings in other words", () => {
  assert.equal(plainer("sabse jyada pending kiska hai is mahine"), "pending list is mahine batao");
  assert.equal(plainer("sabse kharab score kiska hai"), "bottom 10 batao");
  assert.equal(plainer("sabse kam pending kiska hai"), null);
  assert.equal(plainer("QC ka score"), "QC ka score");
  assert.ok(understood("khushi ka score is mahine", rows)); assert.ok(!understood("khushi ka score gana sunao", rows));
});
test("arithmetic", () => {
  assert.equal(calculate("125000*18%").result, 22500); assert.equal(calculate("(2+3)*-4/8").result, -2.5); assert.equal(calculate("0.1+0.2").result, 0.3);
  for (const bad of ["1/0", "2+", "(1", "process.exit()", "", "2 3)"]) assert.ok(calculate(bad).error, bad);
  assert.equal(calcAnswer("1,25,000 ka 18% gst kitna hoga", true), "1,25,000 ka 18% = 22,500.\n- Jodkar total: 1,47,500");
  assert.equal(calcAnswer("18% of 125000", false), "18% of 1,25,000 = 22,500.");
  for (const q of ["12/12/2026", "01-12-2026", "2026", "top 10", "QC score 2025", "R-1024"]) assert.equal(calcAnswer(q, true), null, q);
});
test("the AI's reading of the question is sent apart from its answer", () => {
  const go = (...parts) => { const got = { asked: "", text: "" }, s = splitAsked((v) => (got.asked = v.trim()), (v) => (got.text += v)); parts.forEach(s.text); s.end(); return got; };
  assert.deepEqual(go("Aapka sa", "wal: QC ka score?\n", "\nScore -20", " hai."), { asked: "QC ka score?", text: "Score -20 hai." });
  assert.deepEqual(go("Aap ", "kaise hain\nok"), { asked: "", text: "Aap kaise hain\nok" });
  assert.deepEqual(go("Your question: x"), { asked: "", text: "Your question: x" });
});

async function server(t, ai) {
  const app = express(); app.use(express.json());
  const down = async () => { throw new Error("403"); };
  registerAssistantRoutes(app, { get: () => ({ rows, version: "v", asOf: new Date().toISOString() }) }, { getSystems: down, getMis: down, ai });
  const srv = await new Promise((r) => { const s = http.createServer(app).listen(0, "127.0.0.1", () => r(s)); });
  t.after(() => { srv.closeAllConnections(); srv.close(); });
  let n = 0;
  return async (question, history) => {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/assistant/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, history, visitor: `visitor-${100 + n++}` }) });
    const ev = (await r.text()).trim().split("\n").map((x) => JSON.parse(x));
    return { asked: ev.filter((e) => e.t === "asked").at(-1)?.v, said: ev.filter((e) => e.t === "text").map((e) => e.v).join(""), last: ev.at(-1) };
  };
}
test("route without the AI: messy questions still get the right numbers", async (t) => {
  const key = process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY; t.after(() => { if (key) process.env.GEMINI_API_KEY = key; });
  const ask = await server(t);
  let r = await ask("jaysh ka scor btao"); assert.equal(r.asked, "Jaysh ka score batao"); assert.match(r.said, /^Jayesh_61 \(QC\) ka total score -30\.00/);
  r = await ask("manish ka scor"); assert.equal(r.last.kind, "clarify"); assert.deepEqual(r.last.suggestions, ["Manish_157 score", "Manish Master score"]);
  r = await ask("Manish_157 score"); assert.match(r.said, /^Manish_157/);
  r = await ask("kis department pe sabse pehle dhyan dena chahiye"); assert.match(r.said, /^Sabse pehle C STORE par/);
  assert.match((await ask("mohit ka score kya hai")).said, /nahi mila/);
  assert.match((await ask("mera score kya hai")).said, /naam likhiye/);
  r = await ask("team ko ek mail likh do pending ke liye"); assert.equal(r.last.code, "no_key"); assert.match(r.last.message, /AI se hi/);
});
test("route with the AI: ready answers no longer take questions they only half read", async (t) => {
  let sent;
  const ai = { interactions: { create: async (q) => { sent = q; return (async function* () {
    yield { event_type: "step.start", index: 0, step: { type: "model_output", content: [] } };
    yield { event_type: "step.delta", index: 0, delta: { type: "text", text: "Aapka sawal: Team ke liye mail\nPriya team, ..." } };
    yield { event_type: "interaction.completed", interaction: {} };
  })(); } } };
  const ask = await server(t, ai);
  const r = await ask("team ko ek mail likh do pendng ke liye", [{ role: "user", text: "Jayesh ka score" }]);
  assert.equal(r.asked, "Team ke liye mail"); assert.equal(r.said, "Priya team, ..."); assert.equal(r.last.kind, "general");
  assert.match(sent.input.at(-1).content[0].text, /pendng[^]*It may mean: "team ko ek mail likh do pending ke liye"/);
  assert.equal((await ask("excel me vlookup kaise lagate hain")).said, "Priya team, ...");
});
