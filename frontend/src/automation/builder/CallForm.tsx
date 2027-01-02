import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { ConnectionName } from "../shared/connection.ts";
import { CALL_METHODS, type BoxData, type CallMethod } from "../shared/flow.ts";
import { api } from "../api.ts";
import { ConnectionDialog } from "../ConnectionDialog.tsx";
import { useMay } from "../session.ts";
import { Button, Field, IconButton } from "../ui.tsx";
import type { Props } from "./BoxForm.tsx";
import { newId } from "./canvas.ts";
import { PairList } from "./lists.tsx";
import { TextWithWords } from "./TextWithWords.tsx";

export const loadConnections = () => api<ConnectionName[]>("GET", "/workflows/connections");

export function CallForm({ data, set, words, connections, onConnections }: Props<"call">) {
  const mayAdd = useMay()("connections", "change");
  const [adding, setAdding] = useState(false);
  const chosen = connections.find((c) => c.id === data.connectionId);
  const choose = (id: string, all = connections) => set({ connectionId: id, ...(id && !data.url.trim() ? { url: `${all.find((c) => c.id === id)?.site ?? ""}/` } : {}) });
  const get = data.method === "GET";
  const keep = (id: string, part: Partial<BoxData["call"]["keep"][number]>) => set({ keep: data.keep.map((k) => (k.id === id ? { ...k, ...part } : k)) });
  return (
    <>
      <Field label="What to do" hint={get ? "If it does not work, it is tried up to 5 times." : "It is not tried again by itself, so that nothing is done twice."}>
        {(id) => <select id={id} value={data.method} onChange={(e) => set({ method: e.target.value as CallMethod })}>{Object.entries(CALL_METHODS).map(([method, name]) => <option key={method} value={method}>{name} ({method})</option>)}</select>}
      </Field>
      <Field label="Connection" hint={chosen ? `Its key goes along, to ${chosen.site} only.` : "Choose the account whose key goes along."}>
        {(id) => (
          <select id={id} value={data.connectionId ?? ""} onChange={(e) => (e.target.value === "add" ? setAdding(true) : choose(e.target.value))}>
            <option value="">No key needed</option>
            {data.connectionId && !chosen && <option value={data.connectionId}>One that was deleted</option>}
            {connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            {mayAdd && <option value="add">Add connection…</option>}
          </select>
        )}
      </Field>
      {adding && <ConnectionDialog connection={null} only="key" onClose={() => setAdding(false)} onSaved={async (id) => { const all = await loadConnections(); onConnections(all); choose(id, all); setAdding(false); }} />}
      <TextWithWords label="Address" hint="From the other program's guide. It starts with https://" value={data.url} onChange={(url) => set({ url })} words={words} />
      {!get && <PairList legend="Send (as JSON)" name="Field" placeholder="Name of the field" one="field" items={data.fields} words={words} onChange={(fields) => set({ fields })} />}
      <details className="lines" open={data.headers.length > 0}>
        <summary>Other headers</summary>
        <p className="hint">For what the program's guide asks for besides the key. A key is safer in a connection: here, everyone who may change workflows can read it.</p>
        <PairList legend="Headers" name="Header" placeholder="Accept-Language" one="header" items={data.headers} words={words} onChange={(headers) => set({ headers })} />
      </details>
      <fieldset>
        <legend>Keep from the answer</legend>
        {data.keep.length > 0 && <div className="item item-heads" aria-hidden><span>Field in the answer</span><span>Keep it as</span></div>}
        {data.keep.map((k, i) => (
          <div key={k.id} className="item">
            <input aria-label={`Field in the answer ${i + 1}`} value={k.field} placeholder="data.price" onChange={(e) => keep(k.id, { field: e.target.value })} />
            <input aria-label={`Keep it as ${i + 1}`} value={k.saveAs} placeholder="price" onChange={(e) => keep(k.id, { saveAs: e.target.value })} />
            <IconButton label={`Remove kept value ${i + 1}`} onClick={() => set({ keep: data.keep.filter((x) => x.id !== k.id) })}><X size={16} /></IconButton>
          </div>
        ))}
        <Button onClick={() => set({ keep: [...data.keep, { id: newId(), field: "", saveAs: "" }] })}><Plus size={16} /> Add value</Button>
        <p className="hint">{get ? "Press Test to see the whole answer. " : "Run history shows the whole answer. "}A dot goes one level down: data.price. In a list, items.1.name is the first one. If the answer is plain text, its field is called answer.</p>
      </fieldset>
    </>
  );
}
