import test from "node:test";
import assert from "node:assert/strict";
import { spokenSentences, speechLang, forSpeech } from "../../frontend/src/assistant/voice.js";

test("only finished sentences are spoken while an answer is arriving", () => {
  assert.deepEqual(spokenSentences("Score is -15.", false), []);
  assert.deepEqual(spokenSentences("Score is -15.51% this month. Pen", false), ["Score is -15.51% this month."]);
  assert.deepEqual(spokenSentences("Score is -15.51% this month", true), ["Score is -15.51% this month"]);
});

test("at most two sentences are spoken, without symbols", () => {
  assert.deepEqual(spokenSentences("**One.** Two!\n- Three. Four.", true), ["One. Two!", "Three."]);
  assert.deepEqual(spokenSentences("पहला वाक्य। दूसरा वाक्य। तीसरा।", true), ["पहला वाक्य।", "दूसरा वाक्य।"]);
});

test("a heading is spoken with its first line", () => {
  assert.deepEqual(spokenSentences("Total: 12.\nMost pending:\n- MDO: 5,749\n- QC: 3", true), ["Total: 12.", "Most pending: MDO: 5,749"]);
  assert.deepEqual(spokenSentences("Total: 12.\nMost pending:\n- MD", false), ["Total: 12."]);
});

test("voice language follows the script of the answer", () => {
  assert.equal(speechLang("Total pending is 12"), "en-IN");
  assert.equal(speechLang("कुल पेंडिंग 12"), "hi-IN");
  assert.equal(speechLang("કુલ પેન્ડિંગ 12"), "gu-IN");
});

test("a minus score is said as minus, dates and ranges are left alone", () => {
  assert.equal(forSpeech("Score: -15.5% (-3)", "en-IN"), "Score: minus 15.5% (minus 3)");
  assert.equal(forSpeech("स्कोर -8%", "hi-IN"), "स्कोर माइनस 8%");
  assert.equal(forSpeech("01-12-2026 to 5-7", "en-IN"), "01-12-2026 to 5-7");
});

test("Hinglish gets the Hindi voice, employee codes are not read out", () => {
  assert.equal(speechLang("Roshani ka score kam hai"), "hi-IN");
  assert.deepEqual(spokenSentences("Roshani_10847 (MDO) ka score -15.5 hai.", true), ["Roshani (MDO) ka score -15.5 hai."]);
});
