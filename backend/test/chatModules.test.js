import test from "node:test";
import assert from "node:assert/strict";
import { deleteChat, editChat, groupChats, loadChats, restoreChat, saveChat } from "../../frontend/src/assistant/history.js";
import { commandsOf, matchCommands, suggestionsOf, toCsv, PLUGINS } from "../../frontend/src/assistant/modules.js";
import { PERSONAS, chooseVoice, genderOf } from "../../frontend/src/assistant/voice.js";

const memory = (limit = Infinity) => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { if (v.length > limit) throw new Error("QuotaExceededError"); m[k] = v; } }; };
const talk = (q, state = "done") => [{ id: 1, role: "user", text: q, state: "done" }, { id: 2, role: "assistant", text: "ok", state }];

test("chats are saved per user, renamed, pinned, deleted and restored", () => {
  const s = memory();
  saveChat("a", "1", talk("QC score"), s, 1); saveChat("a", "2", talk("Total pending"), s, 2);
  assert.deepEqual(loadChats("a", s).map((c) => c.title), ["Total pending", "QC score"]);
  assert.deepEqual(loadChats("b", s), []);
  editChat("a", "1", { title: "Mine", pinned: true }, s);
  saveChat("a", "1", talk("QC score"), s, 3); // a new answer keeps the name and the pin
  assert.deepEqual([loadChats("a", s)[0].title, loadChats("a", s)[0].pinned], ["Mine", true]);
  const gone = loadChats("a", s)[1]; deleteChat("a", "2", s);
  assert.equal(loadChats("a", s).length, 1); restoreChat("a", gone, s); assert.equal(loadChats("a", s).length, 2);
});
test("an unfinished answer is saved as stopped, damaged storage is ignored", () => {
  const s = memory(); saveChat("a", "1", talk("x", "wait"), s);
  assert.equal(loadChats("a", s)[0].msgs[1].state, "stopped");
  s.setItem("bsm-chats:a", "{oops"); assert.deepEqual(loadChats("a", s), []);
});
test("a full browser drops the oldest chats, not pinned ones or the one in use", () => {
  const s = memory(520);
  saveChat("a", "p", talk("pinned"), s, 1); editChat("a", "p", { pinned: true }, s);
  for (let i = 2; i < 8; i++) assert.ok(saveChat("a", `c${i}`, talk(`q${i}`), s, i));
  const ids = loadChats("a", s).map((c) => c.id);
  assert.equal(ids[0], "p"); assert.equal(ids[1], "c7"); assert.ok(!ids.includes("c2"));
  assert.equal(saveChat("a", "big", talk("x".repeat(900)), memory(100)), null);
  const many = memory(); for (let i = 0; i < 60; i++) saveChat("a", `${i}`, talk("q"), many, i);
  assert.equal(loadChats("a", many).length, 50);
});
test("history groups by day and searches inside messages", () => {
  const now = new Date(2026, 11, 28, 15), at = (d, h = 12) => new Date(2026, 11, d, h).getTime();
  const list = [[28, "a"], [27, "b"], [23, "c"], [1, "d"]].map(([d, id]) => ({ id, title: id, at: at(d), msgs: talk(`about ${id}`) }));
  assert.deepEqual(groupChats(list, "", now).map((g) => g.name), ["Today", "Yesterday", "Previous 7 days", "Older"]);
  assert.deepEqual(groupChats(list, "ABOUT C", now).flatMap((g) => g.chats.map((c) => c.id)), ["c"]);
});

const v = (lang, name) => ({ lang, name });
const edge = [v("en-US", "Microsoft David - English (United States)"), v("en-IN", "Microsoft Neerja Online (Natural) - English (India)"), v("en-IN", "Microsoft Prabhat Online (Natural) - English (India)"),
  v("gu-IN", "Microsoft ધ્વની Online (Natural) - Gujarati (India)"), v("gu-IN", "Microsoft નિરંજન Online (Natural) - Gujarati (India)"), v("hi-IN", "Microsoft स्वरा Online (Natural) - Hindi (India)"), v("hi-IN", "Microsoft मधुर Online (Natural) - Hindi (India)")];
const chrome = [v("en-US", "Microsoft David - English (United States)"), v("en-US", "Microsoft Mark - English (United States)"), v("en-US", "Microsoft Zira - English (United States)"), v("en-US", "Google US English"), v("en-GB", "Google UK English Female"), v("en-GB", "Google UK English Male"), v("hi-IN", "Google हिन्दी")];
test("two male and two female voices, never two that sound the same", () => {
  assert.deepEqual(PERSONAS.map((p) => p.gender), ["male", "male", "female", "female"]);
  for (const [voices, langs] of [[edge, ["en-IN", "hi-IN", "gu-IN"]], [chrome, ["en-IN", "hi-IN"]]]) for (const lang of langs) {
    const used = PERSONAS.map((p) => chooseVoice(lang, p, voices));
    assert.equal(new Set(used.map((u) => `${u.voice.name}|${u.pitch}`)).size, 4, lang);
    used.forEach((u, i) => { if (u.match) assert.equal(genderOf(u.voice), PERSONAS[i].gender); });
  }
  assert.match(chooseVoice("hi-IN", PERSONAS[0], edge).voice.name, /मधुर/);
  assert.equal(chooseVoice("hi-IN", PERSONAS[0], chrome).match, false);
  assert.equal(chooseVoice("gu-IN", PERSONAS[0], chrome), null);
});

test("commands follow the plugins that are on", () => {
  assert.deepEqual(matchCommands("/to", []).map((c) => c.cmd), ["top", "today"]);
  assert.deepEqual(matchCommands("/to", ["briefing"]).map((c) => c.cmd), ["top"]);
  assert.deepEqual(matchCommands("top", []), []); assert.deepEqual(matchCommands("/top x", []), []);
  assert.equal(suggestionsOf([])[0], "Performance report"); assert.deepEqual(suggestionsOf(PLUGINS.map((p) => p.id)), []);
  assert.equal(new Set(commandsOf([]).map((c) => c.cmd)).size, commandsOf([]).length);
});
test("CSV keeps numbers and does not let text run as a formula", () => {
  assert.equal(toCsv({ columns: ["Name", "Tasks"], rows: [["A, B", "34,612"], ["=1+1", "-21.05"], ['x"y', "1,23,456"]] }),
    'Name,Tasks\r\n"A, B",34612\r\n\'=1+1,-21.05\r\n"x""y",123456');
});
