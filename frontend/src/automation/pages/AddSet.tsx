import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FileUp } from "lucide-react";
import type { AddedSet } from "../shared/api.ts";
import { api } from "../api.ts";
import { Button, Dialog, ErrorNote, plural, useAction } from "../ui.tsx";

const PARTS: [part: keyof AddedSet["added"], one: string, path: string][] = [
  ["templates", "template", "/templates"], ["workflows", "workflow", "/automations"], ["bots", "bot", "/bots"], ["segments", "segment", "/contacts/segments"], ["fields", "contact field", "/contacts/fields"],
];

/** Adds a ready set from a file: templates, workflows, bots, segments and fields that belong together. */
export function AddSet({ onAdded }: { onAdded: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<AddedSet | null>(null);
  const { error, busy, run } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const add = (file: File) => run(async () => {
    let set: unknown;
    try { set = JSON.parse(await file.text()); } catch { throw new Error("This file cannot be read. Choose the set file, which ends in .json."); }
    setDone(await api<AddedSet>("POST", "/sets", set));
    await onAdded();
  });
  const added = done ? PARTS.filter(([part]) => done.added[part].length) : [];
  return (
    <>
      <Button onClick={() => { setDone(null); setOpen(true); }}><FileUp size={17} aria-hidden /> Add from a file</Button>
      {open && (
        <Dialog title={done ? `"${done.name}" is added` : "Add a ready set"} onClose={() => setOpen(false)}>
          {error && <ErrorNote>{error}</ErrorNote>}
          {done ? (
            <>
              {added.length ? <ul className="added">{added.map(([part, one, path]) => <li key={part}><Link to={path} onClick={() => setOpen(false)}>{plural(done.added[part].length, one)}</Link><p className="muted small">{done.added[part].join(", ")}</p></li>)}</ul> : <p>Everything in this file was here already.</p>}
              {done.kept > 0 && added.length > 0 && <p className="hint">{plural(done.kept, "thing")} with the same name {done.kept === 1 ? "was" : "were"} here already and {done.kept === 1 ? "stays as it is" : "stay as they are"}.</p>}
              <p className="hint">Nothing is switched on, and no template has gone to Meta yet.</p>
              <Button look="main" onClick={() => setOpen(false)}>Close</Button>
            </>
          ) : (
            <>
              <p>A set file brings templates, workflows, bots, segments and contact fields that belong together. What you have under the same name stays as it is.</p>
              <Button look="main" busy={busy} onClick={() => input.current?.click()}><FileUp size={17} aria-hidden /> {busy ? "Adding" : "Choose the file"}</Button>
              <input ref={input} type="file" className="sr" aria-label="Set file" accept=".json,application/json" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void add(file); }} />
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
