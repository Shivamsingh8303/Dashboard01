/** Parts that several box forms share. */
import { Plus, X } from "lucide-react";
import type { Pair, RuleOp } from "../shared/flow.ts";
import { Button, IconButton } from "../ui.tsx";
import { newId } from "./canvas.ts";
import { TextWithWords } from "./TextWithWords.tsx";

const OPS: Record<RuleOp, string> = { equals: "is", not: "is not", contains: "has the word", between: "is from … to", atLeast: "is at least", atMost: "is at most", empty: "is empty", filled: "is not empty" };

export const OpSelect = ({ label, value, onChange }: { label: string; value: RuleOp; onChange: (op: RuleOp) => void }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as RuleOp)}>{Object.entries(OPS).map(([op, name]) => <option key={op} value={op}>{name}</option>)}</select>
);

/** Names with values that may hold {{words}}. `one`: what a line is called. */
export function PairList({ legend, name, placeholder, one, items, words, onChange }: { legend: string; name: string; placeholder: string; one: string; items: Pair[]; words: string[]; onChange: (items: Pair[]) => void }) {
  const change = (id: string, part: Partial<Pair>) => onChange(items.map((p) => (p.id === id ? { ...p, ...part } : p)));
  return (
    <fieldset>
      <legend>{legend}</legend>
      {items.map((p, i) => (
        <div key={p.id} className="item item-column">
          <input aria-label={`${name} ${i + 1}`} placeholder={placeholder} value={p.name} onChange={(e) => change(p.id, { name: e.target.value })} />
          <IconButton label={`Remove ${one} ${i + 1}`} onClick={() => onChange(items.filter((x) => x.id !== p.id))}><X size={16} /></IconButton>
          <TextWithWords label={`${name} ${i + 1}: value`} hideLabel value={p.value} onChange={(value) => change(p.id, { value })} words={words} />
        </div>
      ))}
      <Button onClick={() => onChange([...items, { id: newId(), name: "", value: "" }])}><Plus size={16} /> Add {one}</Button>
    </fieldset>
  );
}
