// Turns a question in Hindi or Gujarati letters into the Hinglish the ready answers understand.
// The mic writes Hindi speech in these letters: "क्यूसी डिपार्टमेंट का स्कोर" -> "qc department ka score".
const WORDS = {
  score: "स्कोर", scoring: "स्कोरिंग", report: "रिपोर्ट", performance: "परफॉर्मेंस परफॉरमेंस परफोर्मेंस", dashboard: "डैशबोर्ड", department: "डिपार्टमेंट डिपार्टमेन्ट विभाग", employee: "एम्प्लॉई एम्प्लोई कर्मचारी",
  doer: "डूअर डोअर", pending: "पेंडिंग पेन्डिंग", total: "टोटल", summary: "समरी सारांश", trend: "ट्रेंड", formula: "फॉर्मूला फार्मूला", system: "सिस्टम", checklist: "चेकलिस्ट", master: "मास्टर", company: "कंपनी कम्पनी", mill: "मिल",
  bhaskar: "भास्कर", silk: "सिल्क", mills: "मिल्स", details: "डिटेल डिटेल्स जानकारी", address: "एड्रेस पता", late: "लेट", complete: "कंप्लीट", top: "टॉप", list: "लिस्ट", chart: "चार्ट", sheet: "शीट", data: "डाटा डेटा", status: "स्टेटस", payment: "पेमेंट", reason: "रीजन", versus: "वर्सेस",
  developer: "डेवलपर", creator: "क्रिएटर", month: "मंथ", year: "ईयर", wise: "वाइज वाइज़", working: "वर्किंग",
  qc: "क्यूसी क्युसी", mdo: "एमडीओ", mis: "एमआईएस", hr: "एचआर", ca: "सीए", crm: "सीआरएम", fms: "एफएमएस", it: "आईटी", ims: "आईएमएस", pms: "पीएमएस",
  ka: "का नो नुं", ki: "की नी", ke: "के ना", ko: "को ने", kya: "क्या शुं", hai: "है छे", hain: "हैं", me: "में मे मां", se: "से थी", aur: "और अने", kyu: "क्यों क्यूं क्यू केम", kaise: "कैसे केवी", kaisa: "कैसा केवो", kitna: "कितना केटलो केटलुं", kitne: "कितने केटला", kitni: "कितनी केटली",
  kaun: "कौन कोण", kisne: "किसने कोणे", kiska: "किसका कोनो", kab: "कब क्यारे", kahan: "कहां क्यां", batao: "बताओ बताइए बताइये बतावो जणावो कहो", dikhao: "दिखाओ दिखाइए", mujhe: "मुझे मने", tumhe: "तुम्हें तुम्हे तुमको तमने", aapko: "आपको", banaya: "बनाया बनाव्या बनाव्युं बनाव्यो", tum: "तुम तमे", aap: "आप", ho: "हो छो",
  sabse: "सबसे सौथी", kam: "कम ओछो ओछुं ओछा", zyada: "ज्यादा वधारे वधु", accha: "अच्छा सारो सारुं", kharab: "खराब", baki: "बाकी", kaam: "काम", kul: "कुल", aaj: "आज आजे आजनो आजनुं", mahina: "महीना महिनो", mahine: "महीने महिने महिना", is: "इस आ", pichle: "पिछले पिछला गया", saal: "साल वर्ष",
  nikalta: "निकलता निकलती", hota: "होता", hoti: "होती", raha: "रहा", hua: "हुआ थयो", sab: "सब", wala: "वाला", wale: "वाले", wali: "वाली",
  january: "जनवरी जान्युआरी", february: "फरवरी फेब्रुआरी", march: "मार्च", april: "अप्रैल एप्रिल", may: "मई", june: "जून", july: "जुलाई जुलाई", august: "अगस्त ऑगस्ट", september: "सितंबर सितम्बर सप्टेम्बर", october: "अक्टूबर ऑक्टोबर", november: "नवंबर नवम्बर", december: "दिसंबर दिसम्बर डिसेम्बर",
};
// One spelling for nukta letters and nasal marks.
const plain = (s) => s.normalize("NFD").replace(/\u093C/g, "").replace(/\u0901/g, "\u0902").normalize("NFC");
const MAP = new Map(Object.entries(WORDS).flatMap(([to, from]) => from.split(" ").map((w) => [plain(w), to])));

const CONS = { क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h" };
const VOWEL = { अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e", "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e", "ं": "n", "ः": "" };
function sound(word) {
  let out = "";
  const c = [...word];
  c.forEach((x, i) => { out += CONS[x] ? CONS[x] + (i < c.length - 1 && (CONS[c[i + 1]] || c[i + 1] === "ं") ? "a" : "") : VOWEL[x] ?? (/[a-z0-9]/i.test(x) ? x : ""); });
  return out;
}

// Names are spelled in many ways (Roshni, Roshani), so compare them by their consonants.
export const nameKey = (s) => {
  const x = s.toLowerCase().replace(/[^a-z]/g, "");
  return (/^[aeiou]/.test(x) ? "a" : "") + x.replace(/ph/g, "f").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/x/g, "ks").replace(/ck/g, "k").replace(/[aeiouyh]/g, "").replace(/(.)\1+/g, "$1");
};
const partsOf = (names) => [...new Set(names.flatMap((n) => n.toLowerCase().split(/[^a-z]+/)).filter((w) => w.length > 2))];
// The one name part that sounds like this word, or null when none or several do.
export function soundsLike(word, names) {
  const key = nameKey(word);
  if (key.length < 2) return null;
  const hits = partsOf(names).filter((p) => nameKey(p) === key);
  return hits.length === 1 ? hits[0] : null;
}

const INDIC = /[\u0900-\u097F\u0A80-\u0AFF]/;
export const isIndic = (s) => INDIC.test(s);
export function toHinglish(question, names) {
  const text = plain(question.replace(/[\u0A80-\u0AFF]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x180))) // both alphabets have the same layout
    .replace(/[\u0966-\u096F]/g, (c) => String(c.charCodeAt(0) - 0x966));
  const word = (w) => {
    if (!INDIC.test(w)) return w;
    if (MAP.has(w)) return MAP.get(w);
    const s = sound(w), name = soundsLike(s, names) || (partsOf(names).includes(s) ? s : null);
    if (name) return name;
    const end = w.match(/^(.{2,})(नो|नी|नुं|ना|ने|मां)$/u); // Gujarati joins "of" and "in" to the word before
    if (end) return `${word(end[1])} ${MAP.get(end[2])}`;
    return s;
  };
  const out = text.split(/([^\p{L}\p{M}\p{N}]+)/u).map(word).join("").replace(/।/g, " ").replace(/\s+/g, " ").trim();
  return /\b(ka|ki|ke|hai|hain|kya|kitn[aei]|kaise|batao)\b/.test(out) ? out : `${out} batao`; // keeps the answer in Hinglish
}
