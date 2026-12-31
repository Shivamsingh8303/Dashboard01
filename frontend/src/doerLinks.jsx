// Doer name -> their own Google Sheet (URL comes from the name chip in
// 'EMPLOYEE LIST', synced to MongoDB as "Link"). Shared by every module.

const isUrl = (v) => /^https?:\/\//i.test(String(v || "").trim());
const key = (name) => String(name || "").trim().toUpperCase();

let LINKS = new Map();

// Build the name -> URL lookup from the loaded data rows.
export function setDoerLinks(rows) {
  const m = new Map();
  for (const r of rows || []) if (isUrl(r.link) && !m.has(key(r.name))) m.set(key(r.name), String(r.link).trim());
  LINKS = m;
}

export function doerLink(name) {
  return LINKS.get(key(name)) || "";
}

// Doer name: clickable (opens their sheet in a new tab) when a link exists.
export function DoerName({ name, link }) {
  const url = isUrl(link) ? String(link).trim() : doerLink(name);
  if (!url) return name;
  return (
    <a className="lk-doer" href={url} target="_blank" rel="noopener noreferrer" title={`Open ${name}'s sheet`}
      onClick={(e) => e.stopPropagation()}
      style={{ color: "inherit", textDecoration: "underline", textDecorationStyle: "dotted", textUnderlineOffset: 3 }}>
      {name}
    </a>
  );
}
