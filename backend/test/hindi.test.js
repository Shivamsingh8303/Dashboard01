import test from "node:test";
import assert from "node:assert/strict";
import { nameKey, soundsLike, toHinglish } from "../assistant/hindi.js";

const names = ["Roshani_10847", "ALKA_4131", "JAYESH_61", "KALPESH MASTER", "Vikash_QC"];
test("Hindi and Gujarati letters become Hinglish", () => {
  for (const [q, want] of [
    ["क्यूसी डिपार्टमेंट का स्कोर कितना है", "qc department ka score kitna hai"], ["रोशनी का स्कोर क्यों कम है", "roshani ka score kyu kam hai"],
    ["अलका की परफॉर्मेंस नवंबर २०२६", "alka ki performance november 2026"], ["તમને કોણે બનાવ્યું", "tumhe kisne banaya batao"],
    ["રોશનીનો સ્કોર કેમ ઓછો છે?", "roshani score kyu kam hai?"], ["टोटल पेंडिंग", "total pending batao"], ["कल्पेश मास्टर का स्कोर", "kalpesh master ka score"],
  ]) assert.equal(toHinglish(q, names), want);
});
test("a name is matched by sound only when one fits", () => {
  assert.equal(nameKey("Roshni"), nameKey("Roshani")); assert.equal(soundsLike("jayes", names), "jayesh");
  assert.equal(soundsLike("Ravi", ["Ravi", "Reva"]), null); assert.equal(soundsLike("zubin", names), null);
});
