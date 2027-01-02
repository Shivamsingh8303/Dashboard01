import { useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import type { HeaderKind } from "./shared/template.ts";
import { uploadFile, uploadUrl } from "./api.ts";
import { Button, IconButton, useAction } from "./ui.tsx";

const ACCEPT: Partial<Record<HeaderKind, string>> = { image: "image/jpeg,image/png", video: "video/mp4", document: "application/pdf" };
const NAMES: Partial<Record<HeaderKind, string>> = { image: "JPG or PNG picture, up to 5 MB", video: "MP4 video, up to 10 MB", document: "PDF, up to 10 MB" };

/** Picks the picture or file of a template's heading and uploads it at once. */
export function FilePick({ id, kind, fileId, onChange }: { id: string; kind: HeaderKind; fileId: string | null; onChange: (fileId: string | null) => void }) {
  const { error, busy, run } = useAction();
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="file-pick">
      {fileId ? (
        <p className="row tight"><a href={uploadUrl(fileId)} target="_blank" rel="noreferrer">{name || "Open the file"}</a><IconButton label="Remove the file" onClick={() => onChange(null)}><X size={16} /></IconButton></p>
      ) : (
        <Button busy={busy} onClick={() => input.current?.click()}><Paperclip size={16} aria-hidden /> {busy ? "Uploading" : "Choose a file"}</Button>
      )}
      <input ref={input} id={id} type="file" className="sr" accept={ACCEPT[kind]} onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void run(async () => { const up = await uploadFile(file); setName(up.name); onChange(up.id); });
      }} />
      <p className="hint">{NAMES[kind]}</p>
      {error && <p className="bad small" role="alert">{error}</p>}
    </div>
  );
}
