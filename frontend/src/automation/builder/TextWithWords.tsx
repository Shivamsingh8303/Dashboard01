import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Field } from "../ui.tsx";

/** Several words in one field. Enter or leaving the field adds the one being written. */
export function Words({ label, words, onChange }: { label: string; words: string[]; onChange: (words: string[]) => void }) {
  const [text, setText] = useState("");
  const add = () => { if (text.trim()) onChange([...words, text.trim()]); setText(""); };
  return (
    <div className="words">
      {words.map((w, i) => <span key={i}>{w}<button type="button" aria-label={`Remove ${w}`} onClick={() => onChange(words.filter((_, x) => x !== i))}><X size={12} /></button></span>)}
      <input aria-label={label} value={text} placeholder={words.length ? "" : "Write and press Enter"} onChange={(e) => setText(e.target.value)} onBlur={add}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); add(); }
          if (e.key === "Backspace" && !text && words.length) onChange(words.slice(0, -1));
        }} />
    </div>
  );
}

/** A text in which values such as {{name}} can be put at the cursor. */
export function TextWithWords({ label, hideLabel, placeholder = "What to write there", hint, value, onChange, words, max, rows }: {
  label: string; hideLabel?: boolean; /** Only shown without a label. */ placeholder?: string; hint?: string; value: string; onChange: (text: string) => void; words: string[]; max?: number; rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  function insert(word: string) {
    const el = ref.current!;
    const at = el.selectionStart ?? value.length;
    const text = `{{${word}}}`;
    onChange(value.slice(0, at) + text + value.slice(el.selectionEnd ?? at));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at + text.length, at + text.length); });
  }
  const Input = rows ? "textarea" : "input";
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className={`with-words ${hideLabel ? "no-label" : ""}`}>
          <Input ref={ref} id={id} rows={rows} value={value} placeholder={hideLabel ? placeholder : undefined} onChange={(e: { target: { value: string } }) => onChange(e.target.value)} />
          <div className="under">
            <select aria-label={`Insert a value into ${label}`} value="" onChange={(e) => insert(e.target.value)}>
              <option value="" disabled>Insert a value</option>
              {words.map((w) => <option key={w}>{w}</option>)}
            </select>
            {max && <small className={value.length > max ? "bad" : "muted"}>{value.length}/{max}</small>}
          </div>
        </div>
      )}
    </Field>
  );
}
