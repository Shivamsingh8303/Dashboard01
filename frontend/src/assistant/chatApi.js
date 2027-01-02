// Talks to POST /assistant/chat, which streams one JSON object per line.
function visitorId() {
  try {
    let id = localStorage.getItem("bsm-visitor");
    if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem("bsm-visitor", id); }
    return id;
  } catch { return ""; }
}

export const chatLogin = { token: "" }; // set by App.jsx
const withLogin = (h) => ({ ...h, Authorization: `Bearer ${chatLogin.token}` });

// New filters for a report's dashboard.
export async function fetchReport(apiUrl, body) {
  const res = await fetch(`${apiUrl}/assistant/report`, { method: "POST", headers: withLogin({ "Content-Type": "application/json" }), body: JSON.stringify(body) });
  const out = await res.json();
  if (!out.ok) throw new Error(out.error || `HTTP ${res.status}`);
  return out;
}

// Which data sources are really connected right now.
export async function fetchConnectors(apiUrl) {
  const res = await fetch(`${apiUrl}/assistant/connectors`, { headers: withLogin() });
  const out = await res.json();
  if (!out.ok) throw new Error(out.error || `HTTP ${res.status}`);
  return out.connectors;
}

export async function askAssistant({ apiUrl, body, signal, onEvent }) {
  const res = await fetch(`${apiUrl}/assistant/chat`, {
    method: "POST", signal,
    headers: withLogin({ "Content-Type": "application/json" }),
    body: JSON.stringify({ ...body, visitor: visitorId() }),
  });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "", ended = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += value;
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const ev = JSON.parse(line);
      if (ev.t === "done" || ev.t === "error") ended = true;
      onEvent(ev);
    }
  }
  if (!ended) throw new Error("Connection closed early");
}
