// Exact arithmetic for the chat, so the AI never works out a figure in its head.
export function calculate(expression) {
  const s = String(expression ?? "").replace(/,/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  if (!s || s.length > 200 || !/^[\d.+\-*/()%]+$/.test(s)) return { error: "Use only numbers and + - * / ( ) %." };
  let i = 0, depth = 0;
  const bad = () => { throw new Error("bad"); };
  const atom = () => {
    if (s[i] === "-") { i++; return -atom(); }
    if (s[i] === "(") { if (++depth > 40) bad(); i++; const v = sum(); if (s[i++] !== ")") bad(); depth--; return percent(v); }
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!m) bad();
    i += m[0].length;
    return percent(Number(m[0]));
  };
  const percent = (v) => { while (s[i] === "%") { i++; v /= 100; } return v; };
  const product = () => { let v = atom(); while (s[i] === "*" || s[i] === "/") { const op = s[i++], r = atom(); v = op === "*" ? v * r : v / r; } return v; };
  const sum = () => { let v = product(); while (s[i] === "+" || s[i] === "-") { const op = s[i++], r = product(); v = op === "+" ? v + r : v - r; } return v; };
  try {
    const v = sum();
    if (i < s.length || !Number.isFinite(v)) bad();
    const result = Number(v.toPrecision(14));
    return { expression: s, result, shown: result.toLocaleString("en-IN", { maximumFractionDigits: 4 }) };
  } catch { return { error: "That calculation is not complete or divides by zero." }; }
}

export const calcDefinition = {
  type: "function", name: "calculate", description: "Exact arithmetic on numbers the user gave. Always use it instead of calculating yourself. 18% of 125000 is 125000*18%.",
  parameters: { type: "object", properties: { expression: { type: "string", description: "Numbers and + - * / ( ) % only" } }, required: ["expression"] },
};

// "125000 ka 18% gst", "18% of 125000", "250*12". null for anything else.
export function calcAnswer(question, hinglish) {
  const q = question.toLowerCase().replace(/(\d),(?=\d)/g, "$1").replace(/[?=]/g, " ").replace(/\s+/g, " ").trim(), N = "(\\d+(?:\\.\\d+)?)";
  const tail = "(?: (?:gst|tax|discount|kitna|kitni|hoga|hota|hai|h|batao|kya|is))*";
  let m = new RegExp(`^${N} (?:ka|ki|ke|par|pe|pr) ${N} ?(?:%|percent)${tail}$`).exec(q), of, p;
  if (m) [, of, p] = m;
  else if ((m = new RegExp(`^(?:what is |calculate )?${N} ?(?:%|percent) (?:gst |tax )?(?:of|on) ${N}${tail}$`).exec(q))) [, p, of] = m;
  if (m) {
    const r = calculate(`${of}*${p}%`), all = calculate(`${of}+${of}*${p}%`), base = calculate(of).shown;
    const tax = /gst|tax/.test(q);
    return `${hinglish ? `${base} ka ${p}% = ${r.shown}` : `${p}% of ${base} = ${r.shown}`}.${tax ? (hinglish ? `\n- Jodkar total: ${all.shown}` : `\n- Total with it added: ${all.shown}`) : ""}`;
  }
  const plain = q.replace(new RegExp(`${tail}$`), "");
  if (!/^[\d.+\-*/()%× ]+$/.test(plain) || !/\d\s*[+*×%]|\d \/ \d|\d\/\d+$|\d - \d/.test(plain) || /^\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?$/.test(plain)) return null; // a date is not a sum
  const r = calculate(plain);
  return r.error ? null : `${plain} = ${r.shown}`;
}
