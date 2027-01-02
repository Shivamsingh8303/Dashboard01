import type { ReactNode } from "react";
import { Copy, ExternalLink, FileText, Image, Phone, Play, Reply } from "lucide-react";
import type { TemplateButton, TemplateContent } from "./shared/template.ts";
import { uploadUrl } from "./api.ts";

const BUTTON_ICONS = { reply: Reply, url: ExternalLink, phone: Phone } satisfies Record<TemplateButton["kind"], typeof Copy>;

/** A template as the party sees it. Blanks without a value stay marked. */
export function TemplatePreview({ content, values = {}, fileId }: { content: TemplateContent; values?: Record<string, string>; fileId?: string | null }) {
  const { header, body, footer, buttons } = content;
  return (
    <div className="preview">
      <div className="bubble">
        {header.kind === "image" && (fileId ? <img src={uploadUrl(fileId)} alt="" /> : <span className="preview-media"><Image size={30} aria-hidden /></span>)}
        {header.kind === "video" && (fileId ? <video src={uploadUrl(fileId)} controls /> : <span className="preview-media"><Play size={30} aria-hidden /></span>)}
        {header.kind === "document" && <span className="preview-media"><FileText size={30} aria-hidden /></span>}
        {header.kind === "text" && header.text && <p className="preview-head">{filled(header.text, "header", values)}</p>}
        <p>{body ? filled(body, "body", values) : <span className="muted">Your message</span>}</p>
        {footer && <p className="muted small">{footer}</p>}
        {buttons.map((b, i) => { const Icon = BUTTON_ICONS[b.kind]; return <span key={i} className="reply"><Icon size={15} aria-hidden /> {b.text || "Button"}</span>; })}
      </div>
    </div>
  );
}

/** The text with its values, and with WhatsApp's *bold*, _italic_ and ~struck~ parts. */
function filled(text: string, prefix: string, values: Record<string, string>): ReactNode[] {
  return text.split(/(\{\{\s*\w+\s*\}\}|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/).map((part, i) => {
    const blank = /^\{\{\s*(\w+)\s*\}\}$/.exec(part)?.[1];
    if (blank) return values[`${prefix}:${blank}`] || <mark key={i}>{`{{${blank}}}`}</mark>;
    const inside = i % 2 ? filled(part.slice(1, -1), prefix, values) : part;
    if (i % 2 === 0) return inside;
    return part[0] === "*" ? <strong key={i}>{inside}</strong> : part[0] === "_" ? <i key={i}>{inside}</i> : <s key={i}>{inside}</s>;
  }) as ReactNode[];
}
