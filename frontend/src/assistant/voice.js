// Voice for the assistant, using the browser's own speech features.
// ChatPanel only uses canListen, listen and createSpeaker, so another voice engine can replace this file.
export const VOICE_LANGS = [["en-IN", "English"], ["hi-IN", "हिन्दी"], ["gu-IN", "ગુજરાતી"]];
const MAX_LISTEN_MS = 20000, END_GRACE_MS = 3000, MAX_SENTENCES = 2, MAX_SENTENCE = 300;

const Recognition = () => window.SpeechRecognition || window.webkitSpeechRecognition;
// Android app web views expose the API but have no speech service behind it.
const inAppView = () => !!window.Capacitor?.isNativePlatform?.() || /; wv\)/.test(navigator.userAgent);
export const canListen = () => !!Recognition() && !inAppView();

const ERRORS = {
  "not-allowed": "Microphone is blocked. Allow it in your browser settings, or type your question.",
  "service-not-allowed": "Voice is not available in this browser. Please type your question.",
  "audio-capture": "No microphone found on this device. Connect a mic or headset, or type your question.",
  "no-speech": "Did not hear anything. Tap the mic and try again.",
  "language-not-supported": "This browser cannot listen in this language. Please type your question.",
  network: "Voice could not connect. Try again, or type your question.",
};

// Listens for one question. The browser stops by itself on silence.
// onEnd is called once with (text, errorMessage); it is not called after cancel().
export function listen({ lang, onText, onEnd }) {
  const rec = new (Recognition())();
  let text = "", error = "", over = false, grace;
  const finish = () => {
    if (over) return;
    over = true; clearTimeout(limit); clearTimeout(grace);
    onEnd(text, text ? "" : error || ERRORS["no-speech"]);
  };
  const stop = () => {
    if (over) return;
    try { rec.stop(); } catch { /* already stopped */ }
    clearTimeout(grace);
    grace = setTimeout(() => { finish(); try { rec.abort(); } catch { /* already stopped */ } }, END_GRACE_MS);
  };
  const limit = setTimeout(stop, MAX_LISTEN_MS); // a noisy room may never go silent
  rec.lang = lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  rec.onresult = (e) => {
    if (over) return;
    text = Array.from(e.results, (r) => r[0].transcript).join(" ").replace(/\s+/g, " ").trim();
    onText(text);
  };
  rec.onerror = (e) => { error = ERRORS[e.error] || "Voice did not work. Please type your question."; };
  rec.onend = finish;
  try { rec.start(); } catch { error = "Voice did not start. Please try again."; setTimeout(finish, 0); }
  return {
    stop,
    cancel() { over = true; clearTimeout(limit); clearTimeout(grace); try { rec.abort(); } catch { /* already stopped */ } },
  };
}

const HINGLISH = /\b(hai|hain|ka|ki|ke|nahi|mein|hua|hue|hui|kaam|sabse|aur)\b/i; // Hindi in English letters: a Hindi voice says it properly
export const speechLang = (text) => (/[\u0A80-\u0AFF]/.test(text) ? "gu-IN" : /[\u0900-\u097F]/.test(text) || HINGLISH.test(text) ? "hi-IN" : "en-IN");

// The first finished sentences of an answer that may still be arriving.
export function spokenSentences(text, done, max = MAX_SENTENCES) {
  // A heading such as "Most pending:" is read together with the line after it.
  const parts = text.replace(/:[ \t]*\n+\s*(?:[-•]\s+)?/g, ": ").split(/(?<=[.!?।])\s+|\n+/);
  if (!done) parts.pop(); // the last part may still grow
  return parts
    .map((s) => s.replace(/_\d+\b/g, "").replace(/[*_`#|]/g, "").replace(/^\s*[-•]\s+/, "").trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s))
    .slice(0, max);
}

// Voices often skip a minus sign, which would turn a bad score into a good one.
const MINUS = { "en-IN": "minus ", "hi-IN": "माइनस ", "gu-IN": "માઇનસ " };
export const forSpeech = (s, lang) => s.replace(/(^|[\s(:])[-−](?=\d)/g, (_, a) => a + MINUS[lang]).slice(0, MAX_SENTENCE);

function pickVoice(lang) {
  const all = speechSynthesis.getVoices(), code = (v) => v.lang.replace("_", "-").toLowerCase(), want = lang.toLowerCase();
  return all.find((v) => code(v) === want) || all.find((v) => code(v).split("-")[0] === want.split("-")[0]);
}
function voicesReady() { // Chrome loads its voices a moment after the page
  if (speechSynthesis.getVoices().length) return Promise.resolve();
  return new Promise((ok) => { speechSynthesis.addEventListener("voiceschanged", ok, { once: true }); setTimeout(ok, 1000); });
}

// Reads the start of an answer aloud, sentence by sentence, while it is still being written.
export function createSpeaker({ onSpeaking, onNoVoice }) {
  const works = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  let job = 0, queued = 0, waiting = new Set(); // the set also keeps utterances from being garbage collected mid-speech
  if (works) speechSynthesis.getVoices(); // starts loading the voices
  const stop = () => {
    job++; queued = 0; waiting = new Set();
    if (works) speechSynthesis.cancel();
    onSpeaking(false);
  };
  const say = async (sentence, mine) => {
    let lang = speechLang(sentence);
    if (works) await voicesReady();
    if (mine !== job) return;
    let voice = works && pickVoice(lang);
    if (works && !voice && !/[\u0900-\u0AFF]/.test(sentence)) voice = pickVoice(lang = "en-IN"); // Hinglish without a Hindi voice
    if (!voice) { onNoVoice(VOICE_LANGS.find(([l]) => l === lang)[1]); return; }
    const u = new SpeechSynthesisUtterance(forSpeech(sentence, lang));
    u.voice = voice; u.lang = voice.lang;
    u.onend = u.onerror = () => { if (waiting.delete(u) && !waiting.size) onSpeaking(false); };
    waiting.add(u); onSpeaking(true);
    speechSynthesis.speak(u);
  };
  return {
    stop,
    // Call with the whole answer so far, each time it grows.
    feed(text, done, max) {
      const list = spokenSentences(text, done, max);
      while (queued < list.length) say(list[queued++], job);
    },
  };
}
