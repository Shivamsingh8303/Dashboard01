import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import { FAQ, faqKey, faqQuestions, findFaq } from "../assistant/faq.js";
import { PROCESSES, parseProcess, processQuestions } from "../assistant/fmsProcess.js";
import { runSystemFunction } from "../assistant/systems.js";
import { systemsAnswer } from "../assistant/systemsQuick.js";
import registerAssistantRoutes from "../assistant/route.js";
import { normalizeRow } from "../kpi.js";

console.log = () => {}; console.error = () => {};
const sys = (name, pc, hod, status = "Roll out") => ({ name, file: name, department: "QC", format: "FMS", status, pc, hod, owner: "", doers: "", scoring: "Done", source: "", score: -20, planned: 10, done: 8, pending: 2, onTime: 8, late: 0 });
const data = { systems: [sys("Part Payment", "Roshani", "Mahendrabhai"), sys("EM SCORE FMS", "Jyoti", "Dhaval"), sys("System Creation", "Jyoti", "Vikas 1"), sys("Boiler", "", "Paresh")], period: "01/12/2026 to 27/12/2026", readAt: "2026-12-28T06:00:00.000Z" };
const get = async () => data, down = async () => { throw new Error("403"); };

test("every FMS step question gets that FMS and that step", async () => {
  const all = processQuestions();
  assert.equal(new Set(all).size, all.length);
  for (const q of all) {
    const p = PROCESSES.find((x) => q.startsWith(`${x.say} FMS `)), r = parseProcess(q);
    assert.equal(r?.process, p, q);
    const no = q.match(/step (\d+) kaun/)?.[1];
    if (no) { assert.equal(r.no, Number(no), q); assert.ok((await systemsAnswer(q, down)).text.includes(`step ${no}:`), q); }
  }
});
test("every common question gets its own answer, in both languages", async () => {
  const seen = new Map();
  for (const f of FAQ) {
    assert.ok(f.en && f.hing, f.q[0]);
    for (const q of f.q) { assert.ok(!seen.has(faqKey(q)) || seen.get(faqKey(q)) === f, `same words twice: ${q}`); seen.set(faqKey(q), f); assert.equal(findFaq(q), f, q); }
  }
  assert.match((await systemsAnswer("what is a checklist", down)).text, /^A checklist is/);
  assert.match((await systemsAnswer("checklist kya hai", down)).text, /^Checklist baar baar/);
});
test("there are more than 430 questions with a fixed answer", () => assert.ok(new Set([...processQuestions(), ...faqQuestions()]).size > 430));
test("different wordings of the same question", async () => {
  const ask = async (q) => (await systemsAnswer(q, get))?.text || "";
  assert.match(await ask("who does step 5 in part payment fms"), /step 5: Inform Excise\.\n- Who: PC\n- Time: 30 days/);
  assert.match(await ask("claim form ka last step kaun karta hai"), /step 12/);
  assert.match(await ask("claim fms step 20 kaun karta hai"), /step 20 nahi hai/);
  assert.match(await ask("how many steps in RF fms"), /^RF has 8 steps/);
  assert.match(await ask("sample to 50000 fms step 4"), /feedback/);
});
test("one live field of a system", async () => {
  const ask = async (q) => (await systemsAnswer(q, get))?.text;
  assert.equal(await ask("Part Payment FMS ka PC kaun hai"), "Part Payment ka PC: Roshani.");
  assert.equal(await ask("who is the HOD of EM SCORE FMS"), "HOD of EM SCORE FMS: Dhaval.");
  assert.equal(await ask("System Creation system ka PC kaun hai"), "System Creation ka PC: Jyoti.");
  assert.match(await ask("Boiler FMS ka PC kaun hai"), /nahi likha/);
});
test("live numbers and unclear questions are not taken over", async () => {
  for (const q of ["Part Payment FMS ka score", "RF pending", "boiler fms late", "claim fms on time", "part payment fms last month", "repairing cost kitna hai", "zebra fms steps", "payment kab milega", "QC score", "planned kitna hai"]) {
    assert.equal(parseProcess(q), null, q); assert.equal(findFaq(q), null, q);
  }
});
test("nothing private in answers a guest can read", () => {
  const text = JSON.stringify([PROCESSES, FAQ]);
  assert.doesNotMatch(text, /\d{10}|@|https?:|₹|\bRs\b|rupees/i);
  assert.ok(!PROCESSES.some((p) => /vendor|rokad/i.test(p.name)));
});
test("the AI can read the steps, with the sheet down", async () => {
  const r = await runSystemFunction(down, "getFmsProcess", { name: "Part Payment" });
  assert.equal(r.steps.length, 5); assert.equal(r.steps[4].time, "30 days");
  assert.ok((await runSystemFunction(down, "getFmsProcess", { name: "zebra" })).notFound); assert.ok((await runSystemFunction(down, "getFmsProcess", {})).notFound);
});
test("route: answered without the AI, even with the sheet down", async (t) => {
  const rows = [normalizeRow({ date: "26/12/2026", name: "Roshani", dept: "MDO", planned: 10, actual: 8, onTime: 8, late: 0, pending: 2, score: -20, active: "Active", monthYear: "12/2026", year: "2026" }, 0)];
  const app = express(); app.use(express.json());
  registerAssistantRoutes(app, { get: () => ({ rows, version: "v", asOf: new Date().toISOString() }) }, { getSystems: down });
  const srv = await new Promise((r) => { const s = http.createServer(app).listen(0, "127.0.0.1", () => r(s)); });
  t.after(() => { srv.closeAllConnections(); srv.close(); });
  for (const [question, want] of [["Claim FMS step 2 kaun karta hai", /Mahendra Bhai/], ["pc aur doer me kya fark hai", /follow up/]]) {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/assistant/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question }) });
    const ev = (await r.text()).trim().split("\n").map((x) => JSON.parse(x));
    assert.match(ev.filter((e) => e.t === "text").map((e) => e.v).join(""), want); assert.equal(ev.at(-1).kind, "script");
  }
});
