import { useState, useMemo, useEffect, useRef } from "react";
import EmployeeEmails from "./EmployeeEmails";
import { DoerName, setDoerLinks } from "./doerLinks";
import { Fragment, Suspense, createContext, lazy, useContext } from "react";
import DepartmentSystems, { allSystems, forgetSystems, loadSystems } from "./DepartmentSystems";
import Doers from "./Doers";
import Connectors from "./Connectors";
import Erp from "./Erp";
import DoerReport from "./DoerReport";
import DoerCase from "./DoerCase";
import Notices from "./Notices";
import { buildNotices } from "./noticeRules.js";
import AllSystems from "./AllSystems";
import WorkPage from "./WorkPage";
import { PAGES as FMS_PAGES } from "./fms/numbers";
import { PARTS as BOT_PARTS } from "./automation/parts.js";
import { addressOf, usePlace } from "./places";
import Home from "./home/Home";
import { readSaved, save } from "./savedData";
import { dropLogin, keepLogin, readLogin } from "./login";
import { chatLogin } from "./assistant/chatApi";
import ChangePassword from "./ChangePassword";
import ChatPanel from "./assistant/ChatPanel";
import { CorrectionCard, CorrectionPage } from "./Correction";
import { Reveal, MenuIcon, CardDeck, CountUp, Score, DataStamp, SlideRows, Page, Expand, NavMark, useMonthTurn, Bones, Spin, Frame, Toast, calm, shake, ButtonSpin, Confetti, useNewLeader, SPEED, LoadingPage, switchTheme, motionCss, chartMotion } from "./motion";
import {
  SCORE_BANDS, monthlyFrom, yearlyFrom, employeesFrom, scoreOf, byScore, pad, fmtDate,
  normalizeRow, filterRows, aggregateEmployees, aggregateDepartments, kpiTotals, latestScores, periodLabel } from "./kpi";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from "recharts";
import {
  Search, Bell, Sun, Moon, Download, Users, UserCheck, UserX, Activity,
  CheckCircle2, Clock, Award, TrendingUp, TrendingDown, Filter, X,
  Building2, CalendarDays, CalendarRange, Trophy, Sparkles,
  ChevronUp, ChevronDown, ArrowUpDown, ChevronLeft, ChevronRight,
  Lock, Mail, Eye, EyeOff, LogOut, FileText, FileSpreadsheet, FileJson,
  Printer, User, Check, RotateCcw, History, PanelLeftClose, PanelLeftOpen, Settings, RefreshCw, ArrowUp, Rows3, Clock3, DatabaseZap, Layers, Wrench,
  Gauge, Workflow, LayoutDashboard, Home as HomeIcon, UserPlus, ListTree, UserSearch, TriangleAlert, BellRing, Contact, NotebookText, MessageCircleQuestion, ShieldCheck, Plug, Factory, CircleHelp, Bot, Megaphone, RadioTower,
} from "lucide-react";

/* ----------------------------------------------------------------
   BACKEND — Node.js + MongoDB
   Local dev:  VITE_API_URL = "http://localhost:3000"
   Production: VITE_API_URL = your deployed Node URL (e.g. Render)
   Falls back to "http://localhost:3000" if no env var is set.

   Each action is its own POST route on the Node server, e.g.
   api("getData")  ->  POST {API_URL}/getData
   api("loginUser", {...})  ->  POST {API_URL}/loginUser
----------------------------------------------------------------- */
const FmsPages = lazy(() => import("./fms/Fms")); // loaded when an FMS page is opened for the first time
const AdminPanel = lazy(() => import("./admin/Admin.jsx"));
const Automation = lazy(() => import("./automation/Automation.tsx")); // the same
const API_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");
const FORM_URL = (import.meta.env.VITE_FORM_URL || "https://script.google.com/a/macros/bhaskarsilkmills.in/s/AKfycbxnMo8AIgEizuCRtoH4bQdza-nFcepsfgn7ayu-u7tdC1ozbwyr6O7oZW9iNz5ZQBxk/exec").trim();
const SURVEY_URL = (import.meta.env.VITE_SURVEY_URL || "https://script.google.com/macros/s/AKfycbydhRiBn9V6HWm2hjotqePDxRH4kAC-gJD0AV803qGDnSNBvV7tHPLQ6DrRg8QxDXge5w/exec").trim();

// async function api(action, payload = {}) {
//   try {
//     const res = await fetch(`${API_URL}/${action}`, {
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify(payload),
//     });

//     const data = await res.json();

//     if (!res.ok) {
//       throw new Error(data.message || "Request failed");
//     }

//     return data;
//   } catch (error) {
//     console.error("API Error:", error);
//     throw error;
//   }
// }

let loginEnded = () => {}, loginName = ""; // what App does when the server no longer knows the login
let loginToken = ""; // of the person who is logged in; the server checks it for everything an Admin does

async function api(action, payload = {}, token = loginToken) {
  const who = loginName;
  try {
    const res = await fetch(`${API_URL}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(payload),
    });
    if (res.status === 401 && token && token === loginToken) loginEnded();
    const copy = action === "getData" ? res.clone() : null;
    const data = await res.json();
    if (copy && data.ok && data.rows?.length) save(copy, who);
    return data;
  } catch (err) {
    console.error("API error:", err);
    return { ok: false, error: err.message };
  }
}

/* ----------------------------------------------------------------
   THEME TOKENS (Google Looker Studio palette)
----------------------------------------------------------------- */
const TOKENS = {
  light: {
    bg: "#F5F6F8", card: "#FFFFFF", border: "#DADCE0", primary: "#1A73E8", onPrimary: "#FFFFFF",
    success: "#137333", warning: "#FBBC04", danger: "#C5221F", text: "#202124",
    warnText: "#8F4E00", // amber for words and numbers; `warning` is for shapes only
    sub: "#5F6368", hover: "#F1F3F4", track: "#E8EAED",
    header: "#5F6368", // same as sub in light mode
  },
  dark: {
    bg: "#1B1C1F", card: "#26282C", border: "#3C4043", primary: "#8AB4F8", onPrimary: "#202124",
    success: "#81C995", warning: "#FDD663", danger: "#F28B82", text: "#E8EAED", warnText: "#FDD663",
    sub: "#9AA0A6", hover: "#303134", track: "#3C4043",
    header: "#D4AF37", // gold in dark mode
  },
};

const DEPARTMENTS = [
  "MDO", "PRODUCTION", "MAINTENANCE", "MARKET & SALES", "QC", "ADMIN", "MIS",
  "HR", "QA", "ENERGY SAVING", "ACCOUNT", "EXCISE", "CONSULTANT",
];

const DAY = 86400000;

/* ----------------------------------------------------------------
   HELPERS
----------------------------------------------------------------- */
const fmt = (n) => n.toLocaleString("en-US");

// RAG scoring — reversed scale: LOWER score = good (Green), HIGHER score = bad (Red).
// Thresholds are computed from the actual data range so colors always spread,
// whether scores run 0..100, -45..100, or -250..0 (your real sheet values).
const RAG = {
  green: { fg: "#0D652D", bg: "rgba(52,168,83,.20)", label: "Green" },
  amber: { fg: "#8F4E00", bg: "rgba(251,188,4,.24)", label: "Amber" },
  red: { fg: "#B31412", bg: "rgba(234,67,53,.20)", label: "Red" },
};
const RAG_TEXT = { light: ["#0D652D", "#8F4E00", "#B31412"], dark: ["#81C995", "#FDD663", "#F28B82"] };
function setRagTheme(dark) { // score text stays readable on dark cards
  [RAG.green.fg, RAG.amber.fg, RAG.red.fg] = RAG_TEXT[dark ? "dark" : "light"];
}
// Default thirds for a 0..100 scale; replaced at runtime by setRagRange().
let RAG_LOW = 33, RAG_HIGH = 66;
function setRagRange(all) {
  const scores = all?.filter((s) => s != null);
  if (!scores || !scores.length) return;
  const min = Math.min(...scores), max = Math.max(...scores);
  const span = max - min || 1;
  RAG_LOW = min + span / 3;        // green/amber boundary
  RAG_HIGH = min + (span * 2) / 3; // amber/red boundary
}
function ragBand(s) {
  if (s == null) return { fg: "inherit", bg: "transparent", label: "" }; // no planned work, no score
  if (s >= RAG_HIGH) return RAG.green;  // high score = good
  if (s >= RAG_LOW) return RAG.amber;
  return RAG.red;                        // low / most-negative = bad
}
function scoreColor(s) { return ragBand(s).fg; }
function scoreBg(s) { return ragBand(s).bg; }
// Local RAG band relative to a specific list (used so Monthly/Yearly tables,
// whose values cluster tightly, still spread green→red across their own range).
function localBand(value, list) {
  if (!list || !list.length) return RAG.amber;
  const min = Math.min(...list), max = Math.max(...list);
  const span = max - min || 1;
  if (value <= min + span / 3) return RAG.green;
  if (value <= min + (span * 2) / 3) return RAG.amber;
  return RAG.red;
}
function pendingBg(p, max) {
  const ratio = max ? p / max : 0;
  if (ratio > 0.66) return "rgba(234,67,53,.30)";
  if (ratio > 0.33) return "rgba(234,67,53,.15)";
  return "rgba(52,168,83,.15)";
}

const FMS_ICONS = [LayoutDashboard, Layers, ListTree, UserSearch, Gauge, TriangleAlert, BellRing, Contact, NotebookText, MessageCircleQuestion, ShieldCheck];

/* ----------------------------------------------------------------
   SMALL UI PRIMITIVES
----------------------------------------------------------------- */
// Menu icon colours: [light theme, dark theme]. Each page keeps its colour in both themes.
const HUES = {
  blue: ["#1A73E8", "#8AB4F8"], indigo: ["#4F46E5", "#A5B4FC"], violet: ["#7C3AED", "#C4B5FD"], pink: ["#C2267E", "#F9A8D4"],
  red: ["#D32F2F", "#F28B82"], orange: ["#C2510C", "#FDBA74"], amber: ["#A16207", "#FDD663"], green: ["#15803D", "#81C995"],
  teal: ["#0F766E", "#5EEAD4"], sky: ["#0369A1", "#7DD3FC"], slate: ["#475569", "#CBD5E1"],
};
const NAV_HUES = {
  home: "blue", score: "blue", emp: "indigo", doers: "green", dept: "sky", deptTop: "green", deptLow: "red", monthly: "violet", yearly: "pink", scores: "orange", board: "amber",
  bot: "green", fms: "violet", systems: "teal", form: "indigo", survey: "green", correction: "orange", erp: "sky", emails: "red", "a-home": "blue", "a-users": "indigo", "a-roles": "violet", "a-systems": "teal", "a-activity": "orange", connectors: "pink",
};
const BOT_LOOK = { // Marketing Automation Bot: icon and colour of each part
  "bot-home": [LayoutDashboard, "blue"], "bot-marketing": [Megaphone, "orange"], "bot-channels": [RadioTower, "green"], "bot-crm": [Contact, "violet"],
  "bot-chatbots": [Bot, "teal"], "bot-flows": [Workflow, "pink"], "bot-workspace": [Settings, "slate"],
};
const FMS_HUES = ["blue", "teal", "indigo", "sky", "orange", "red", "amber", "green", "pink", "violet", "green"];

// Overview card colours: [light theme, dark theme]. The Average Score card takes the colour of its band instead.
const CARD_COLORS = {
  blue: ["#1A73E8", "#8AB4F8"], green: ["#188038", "#81C995"], red: ["#D93025", "#F28B82"], purple: ["#8430CE", "#C58AF9"],
  teal: ["#00796B", "#4DD0C1"], orange: ["#C5570B", "#FCAD70"], indigo: ["#3F51B5", "#A3B1FF"],
};
// Leans the card towards the mouse. Only sets two CSS variables, so nothing is drawn again by React.
const leanCard = (e) => {
  if (e.pointerType !== "mouse") return;
  const el = e.currentTarget, r = el.getBoundingClientRect();
  el.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 12}deg`);
  el.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 14}deg`);
};
function KpiCard({ t, icon: Icon, label, value, valueColor, ragLabel, color }) {
  const tone = color ? CARD_COLORS[color][t === TOKENS.dark ? 1 : 0] : valueColor || t.primary;
  return (
    <div className="lk-kpi-card" onPointerMove={leanCard} style={{
      "--tone": tone, "--glow": `${tone}40`,
      background: `linear-gradient(160deg, ${tone}1F, ${tone}42), ${t.card}`, border: `1px solid ${tone}66`, borderRadius: 16,
      padding: "18px 20px", display: "flex", flexDirection: "column", gap: 10,
      cursor: "default",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 12.5, color: t.header, fontWeight: 500, letterSpacing: ".1px" }}>{label}</span>
        <div className="lk-kpi-icon" style={{
          width: 36, height: 36, borderRadius: 10, display: "grid", placeItems: "center",
          background: tone, color: t.onPrimary
        }}>
          <Icon size={18} />
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "4px 9px" }}>
        <div className="lk-kpi-val" style={{ fontSize: "clamp(20px, 5vw, 28px)", fontWeight: 700, color: valueColor || t.text, letterSpacing: "-.8px", lineHeight: 1.05, minWidth: 0 }}>{ragLabel ? <Score value={value} /> : <CountUp value={value} />}</div>
        {ragLabel && (
          <span style={{
            padding: "2px 9px", borderRadius: 20, fontSize: 10.5, fontWeight: 700,
            background: scoreBg(parseFloat(value)), color: valueColor
          }}>{ragLabel}</span>
        )}
      </div>
    </div>
  );
}

function Panel({ t, title, action, children, style }) {
  return (
    <div className="lk-panel" style={{
      background: t.card, border: `1px solid ${t.border}`, borderRadius: 16,
      boxShadow: "0 1px 2px rgba(60,64,67,.06), 0 2px 8px rgba(60,64,67,.04)",
      overflow: "hidden", ...style
    }}>
      {title && (
        <div className="lk-panel-head" style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          gap: 12, flexWrap: "wrap", padding: "16px 20px", borderBottom: `1px solid ${t.border}`
        }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: t.text, letterSpacing: "-.2px" }}>{title}</h3>
          {action}
        </div>
      )}
      <div className="lk-panel-body" style={{ padding: 20 }}>{children}</div>
    </div>
  );
}

/* ----------------------------------------------------------------
   FILTER DROPDOWN (multi-select, searchable)
----------------------------------------------------------------- */
function MultiSelect({ t, label, options, selected, setSelected }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const filtered = options.filter((o) => o.toLowerCase().includes(q.toLowerCase()));
  const toggle = (o) => setSelected(selected.includes(o) ? selected.filter((x) => x !== o) : [...selected, o]);
  return (
    <div ref={ref} className="lk-multiselect" style={{ position: "relative", minWidth: 170 }}>
      <button className="lk-hover" onClick={() => setOpen(!open)} style={{
        width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center",
        gap: 8, padding: "9px 14px", borderRadius: 22, border: `1px solid ${t.border}`,
        background: t.card, color: t.text, fontSize: 13, cursor: "pointer", fontWeight: 500
      }}>
        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {label}{selected.length ? ` · ${selected.length}` : ""}
        </span>
        <ChevronDown size={15} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform var(--lk-base) var(--lk-move)" }} />
      </button>
      <Reveal open={open}>
        <div className="lk-multiselect-menu lk-pop" style={{
          position: "absolute", top: "calc(100% + 6px)", left: 0, zIndex: 40, width: 240,
          background: t.card, border: `1px solid ${t.border}`, borderRadius: 10,
          boxShadow: "0 8px 24px rgba(60,64,67,.2)", padding: 8
        }}>
          <div style={{
            display: "flex", alignItems: "center", gap: 6, padding: "6px 8px",
            background: t.hover, borderRadius: 7, marginBottom: 6
          }}>
            <Search size={14} color={t.sub} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…"
              style={{
                border: "none", outline: "none", background: "transparent",
                color: t.text, fontSize: 13, width: "100%"
              }} />
          </div>
          <div style={{ maxHeight: 230, overflowY: "auto" }}>
            {filtered.length > 0 && (
              <label style={{
                display: "flex", alignItems: "center", gap: 9, padding: "7px 8px",
                borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 600, color: t.primary,
                borderBottom: `1px solid ${t.border}`, marginBottom: 2
              }}
                onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                <input type="checkbox"
                  checked={filtered.every((o) => selected.includes(o))}
                  ref={(el) => { if (el) el.indeterminate = filtered.some((o) => selected.includes(o)) && !filtered.every((o) => selected.includes(o)); }}
                  onChange={() => {
                    const allSelected = filtered.every((o) => selected.includes(o));
                    if (allSelected) setSelected(selected.filter((o) => !filtered.includes(o)));
                    else setSelected([...new Set([...selected, ...filtered])]);
                  }}
                  style={{ accentColor: t.primary }} />
                Select all{q ? " (matching)" : ""}
              </label>
            )}
            {filtered.map((o) => (
              <label key={o} style={{
                display: "flex", alignItems: "center", gap: 9, padding: "7px 8px",
                borderRadius: 6, cursor: "pointer", fontSize: 13, color: t.text
              }}
                onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                <input type="checkbox" checked={selected.includes(o)} onChange={() => toggle(o)}
                  style={{ accentColor: t.primary }} />
                {o}
              </label>
            ))}
          </div>
          {selected.length > 0 && (
            <button onClick={() => setSelected([])} style={{
              width: "100%", marginTop: 6,
              padding: "7px", border: "none", borderRadius: 6, background: `${t.danger}14`,
              color: t.danger, fontSize: 12.5, fontWeight: 600, cursor: "pointer"
            }}>
              Clear
            </button>
          )}
        </div>
      </Reveal>
    </div>
  );
}

/* ----------------------------------------------------------------
   DATE RANGE PICKER (Looker Studio style: dual calendar + presets)
----------------------------------------------------------------- */
function Calendar({ t, view, setView, value, onPick, rangeStart, rangeEnd }) {
  const y = view.getFullYear(), mo = view.getMonth();
  const first = new Date(y, mo, 1);
  const turn = useMonthTurn(first);
  const startDow = (first.getDay() + 6) % 7; // Mon-first
  const days = new Date(y, mo + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(new Date(y, mo, d));
  const sameDay = (a, b) => a && b && a.toDateString() === b.toDateString();
  const inRange = (d) => rangeStart && rangeEnd && d >= rangeStart && d <= rangeEnd;
  return (
    <div className="lk-calendar" style={{ minWidth: 188 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 7 }}>
        <button onClick={() => setView(new Date(y, mo - 1, 1))} aria-label="Month before" style={navBtn(t)}><ChevronLeft size={14} /></button>
        <span style={{ fontSize: 12, fontWeight: 600 }}>
          {view.toLocaleString("en-US", { month: "long" })} {y}
        </span>
        <button onClick={() => setView(new Date(y, mo + 1, 1))} aria-label="Next month" style={navBtn(t)}><ChevronRight size={14} /></button>
      </div>
      <div key={`${y}-${mo}`} className={`lk-days ${turn}`} style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 1 }}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <div key={i} style={{ textAlign: "center", fontSize: 9.5, color: t.sub, fontWeight: 600, padding: "1px 0" }}>{d}</div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const sel = sameDay(d, value);
          const within = inRange(d);
          return (
            <button key={i} onClick={() => onPick(d)} style={{
              border: "none", cursor: "pointer", padding: "4px 0", fontSize: 11, borderRadius: 6,
              background: sel ? t.primary : within ? `${t.primary}22` : "transparent",
              color: sel ? t.onPrimary : t.text, fontWeight: sel ? 600 : 400
            }}
              onMouseEnter={(e) => { if (!sel) e.currentTarget.style.background = t.hover; }}
              onMouseLeave={(e) => { if (!sel) e.currentTarget.style.background = within ? `${t.primary}22` : "transparent"; }}>
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
const navBtn = (t) => ({
  border: "none", background: "transparent", color: t.text,
  cursor: "pointer", display: "grid", placeItems: "center", width: 26, height: 26, borderRadius: 6
});

function DateRangePicker({ t, range, setRange, min, max }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(range.start);
  const [end, setEnd] = useState(range.end);
  const [vStart, setVStart] = useState(range.start || min);
  const [vEnd, setVEnd] = useState(range.end || max);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // Anchor presets to TODAY (real calendar), but never beyond the data's max.
  // This stops bad future dates in the data (e.g. 2039) from hijacking the view.
  const todayReal = new Date();
  const validMax = max instanceof Date && !isNaN(max) && max <= todayReal ? max : todayReal;
  const anchor = validMax;
  const aYear = anchor.getFullYear();
  const aMonth = anchor.getMonth();
  const aDay = new Date(aYear, aMonth, anchor.getDate());
  const startOfMonth = new Date(aYear, aMonth, 1);
  const endOfMonth = new Date(aYear, aMonth + 1, 0);
  const startOfYear = new Date(aYear, 0, 1);
  const endOfYear = new Date(aYear, 11, 31);
  const aQuarter = Math.floor(aMonth / 3);            // 0-3
  const startOfQuarter = new Date(aYear, aQuarter * 3, 1);
  const endOfQuarter = new Date(aYear, aQuarter * 3 + 3, 0);
  // Clamp any date into the data's [min, max] window.
  const clamp = (d) => (d < min ? min : d > max ? max : d);

  const presets = [
    ["Last day", () => [aDay, aDay]],
    ["Last 7 days", () => [clamp(new Date(aDay.getTime() - 6 * DAY)), aDay]],
    ["Last 30 days", () => [clamp(new Date(aDay.getTime() - 29 * DAY)), aDay]],
    ["This month", () => [clamp(startOfMonth), clamp(endOfMonth)]],
    ["This quarter", () => [clamp(startOfQuarter), clamp(endOfQuarter)]],
    ["This year", () => [clamp(startOfYear), clamp(endOfYear)]],
    ["All time", () => [min, validMax]],
  ];

  const apply = () => { setRange({ start, end }); setOpen(false); };
  const clear = () => { setStart(null); setEnd(null); setRange({ start: null, end: null }); setOpen(false); };

  // Show a friendly preset name when the selected range matches one exactly.
  const sameDay2 = (a, b) => a && b && a.toDateString() === b.toDateString();
  const matchedPreset = (range.start && range.end)
    ? (presets.find(([, fn]) => {
      const [s, e] = fn();
      return sameDay2(s, range.start) && sameDay2(e, range.end);
    }) || [])[0]
    : null;

  const label = range.start && range.end
    ? (matchedPreset || `${fmtDate(range.start)} – ${fmtDate(range.end)}`)
    : "All dates";

  // When opened with no range yet, pre-fill the data's latest month and point
  // both calendars at real data (not an empty current calendar month).
  useEffect(() => {
    if (open && !range.start && !start) {
      setStart(clamp(startOfMonth));
      setEnd(clamp(endOfMonth));
      setVStart(clamp(startOfMonth));
      setVEnd(clamp(endOfMonth));
    } else if (open) {
      // Always open the calendars on the data range, even if a range is set.
      setVStart((v) => v || clamp(startOfMonth));
      setVEnd((v) => v || clamp(endOfMonth));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={ref} className="lk-date-picker" style={{ position: "relative" }}>
      <button className="lk-date-button lk-hover" aria-label={`Dates: ${label}`} aria-expanded={open} onClick={() => setOpen(!open)} style={{
        display: "flex", alignItems: "center", gap: 8, padding: "9px 14px", borderRadius: 22,
        border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13,
        fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap"
      }}>
        <CalendarRange size={15} color={t.sub} /> {label}
        <ChevronDown size={15} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform var(--lk-base) var(--lk-move)" }} />
      </button>
      <Reveal open={open}>
        <div className="lk-daterange-pop" style={{
          position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 70, color: t.text,
          background: t.card, border: `1px solid ${t.border}`, borderRadius: 12,
          boxShadow: "0 12px 40px rgba(60,64,67,.25)", padding: 12,
          display: "flex", gap: 12, flexWrap: "nowrap", alignItems: "flex-start"
        }}>
          <div style={{
            display: "flex", flexDirection: "column", gap: 2, minWidth: 108,
            borderRight: `1px solid ${t.border}`, paddingRight: 10
          }}>
            {presets.map(([n, fn]) => (
              <button key={n} onClick={() => { const [s, e] = fn(); setStart(s); setEnd(e); setVStart(s); setVEnd(e); }}
                style={{
                  textAlign: "left", border: "none", background: "transparent", color: t.text,
                  fontSize: 11.5, padding: "5px 8px", borderRadius: 6, cursor: "pointer"
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>{n}</button>
            ))}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="lk-calendar-pair" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              <div>
                <div style={{ textAlign: "center", fontSize: 10.5, fontWeight: 600, color: t.sub, marginBottom: 5 }}>Start date</div>
                <Calendar t={t} view={vStart} setView={setVStart} value={start}
                  rangeStart={start} rangeEnd={end}
                  onPick={(d) => { setStart(d); if (end && d > end) setEnd(d); }} />
              </div>
              <div>
                <div style={{ textAlign: "center", fontSize: 10.5, fontWeight: 600, color: t.sub, marginBottom: 5 }}>End date</div>
                <Calendar t={t} view={vEnd} setView={setVEnd} value={end}
                  rangeStart={start} rangeEnd={end}
                  onPick={(d) => { if (start && d < start) setStart(d); setEnd(d); }} />
              </div>
            </div>
            <div className="lk-date-actions" style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
              <button onClick={clear} style={{
                border: "none", background: "transparent", color: t.sub,
                fontSize: 13, fontWeight: 600, cursor: "pointer", padding: "8px 14px"
              }}>Clear</button>
              <button onClick={apply} disabled={!start || !end} style={{
                border: "none", borderRadius: 20,
                background: (!start || !end) ? t.track : t.primary, color: (!start || !end) ? t.sub : t.onPrimary, fontSize: 13,
                fontWeight: 600, cursor: (!start || !end) ? "not-allowed" : "pointer", padding: "8px 20px"
              }}>Apply</button>
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  );
}

/* ----------------------------------------------------------------
   AUTH — backed by MongoDB "users" collection (Node.js backend)
   Fields: fullName, email, mobile, username, password, role, status
----------------------------------------------------------------- */
// Module-level so they aren't recreated each render (avoids input focus loss).
function LoginWrap({ icon: Ic, t, children }) {
  return (
    <div style={{ position: "relative", margin: "6px 0 14px" }}>
      <Ic size={17} color={t.sub} style={{ position: "absolute", left: 14, top: 13 }} />
      {children}
    </div>
  );
}
// A column heading that sorts: a real button, so the keyboard and screen readers can use it too.
function SortHead({ on, dir, onSort, align, children }) {
  const inside = { display: "inline-flex", alignItems: "center", gap: 4, justifyContent: align === "right" ? "flex-end" : "flex-start" };
  if (!onSort) return <span style={inside}>{children}</span>;
  return (
    <button type="button" className="lk-sort" onClick={onSort} style={{ ...inside, padding: "11px 12px", margin: "-11px -12px", border: "none", background: "transparent", color: "inherit", font: "inherit", letterSpacing: "inherit", textTransform: "inherit", whiteSpace: "nowrap", cursor: "pointer" }}>
      {children}
      {on ? (dir === "desc" ? <ChevronDown size={13} /> : <ChevronUp size={13} />) : <ArrowUpDown size={12} style={{ opacity: .4 }} />}
    </button>
  );
}
const ariaSort = (on, dir) => (on ? (dir === "desc" ? "descending" : "ascending") : undefined);

// The heading of a table column. It lives outside App: made again on each render, its button would lose the keyboard.
const TableSort = createContext(null);
function Th({ k, children, align = "left" }) {
  const { t, sort, setSort } = useContext(TableSort);
  return (
    <th aria-sort={ariaSort(k && sort.key === k, sort.dir)}
      style={{
        padding: "11px 12px", textAlign: align, fontSize: 12, fontWeight: 800, color: t.header,
        userSelect: "none", position: "sticky", top: 0,
        background: t.hover, whiteSpace: "nowrap"
      }}>
      <SortHead on={sort.key === k} dir={sort.dir} align={align}
        onSort={k && (() => setSort({ key: k, dir: sort.key === k && sort.dir === "desc" ? "asc" : "desc" }))}>{children}</SortHead>
    </th>
  );
}

function LoginLabel({ t, id, children }) {
  return <label htmlFor={id} style={{ fontSize: 12.5, fontWeight: 600, color: t.sub }}>{children}</label>;
}

function LoginPage({ onLogin, onChoose, note }) {
  const t = TOKENS.light;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(note || "");
  const card = useRef(null), pwBox = useRef(null);
  const refuse = (text) => {
    setErr(text); shake(card.current);
    // On a phone the message can be above the screen when the button is pressed.
    setTimeout(() => card.current?.querySelector("[role=alert]")?.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" }), SPEED.base);
  };
  const [toast, setToast] = useState("");
  const [showPw, setShowPw] = useState(false);

  // login fields (username OR email)
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [remember, setRemember] = useState(true);

  const doLogin = async () => {
    setErr(""); setBusy(true);
    const r = await api("loginUser", { loginId: loginId.trim(), password: loginPw });
    if (r.ok && !r.token) { setBusy(false); return refuse("The login could not be started. Try again."); }
    if (r.ok && r.user.mustChange) return onChoose({ ...r.user, token: r.token, remember });
    const more = r.ok ? await onLogin({ ...r.user, token: r.token }, remember) : null;
    if (r.ok && more.ok) return;
    setBusy(false);
    refuse(r.ok ? more.error || "The login could not be finished. Try again." : r.error || "Invalid credentials.");
  };

  const field = {
    width: "100%", padding: "12px 14px 12px 42px", borderRadius: 10,
    border: `1px solid ${t.border}`, fontSize: 14, outline: "none", color: t.text,
    background: "#fff", boxSizing: "border-box",
  };

  return (
    <div className="lk-login-page" style={{
      minHeight: "100vh", display: "grid", placeItems: "center",
      fontFamily: "'Inter','Google Sans','Segoe UI',Roboto,system-ui,sans-serif",
      background: "radial-gradient(1200px 600px at 50% -10%, #E8F0FE 0%, #F5F6F8 45%, #E6F4EA 100%)",
      padding: 20, WebkitFontSmoothing: "antialiased"
    }}>
      <style>{`
        body{margin:0}
        .lk-login input{transition:border-color var(--lk-fast), box-shadow var(--lk-fast)}
        .lk-login input:focus{outline:none;border-color:#1A73E8!important;box-shadow:0 0 0 3px rgba(26,115,232,.2)!important}
        .lk-login{animation:lkPage var(--lk-slow) var(--lk-ease) backwards}
        .lk-login button{transition:transform var(--lk-fast), background var(--lk-fast), color var(--lk-fast), opacity var(--lk-fast)}
        .lk-login button:disabled{opacity:.85}
        .lk-login button:active{transform:scale(.98)}
        /* Tablet */
        @media(max-width:768px){
          .lk-login-page{padding:32px 24px!important}
          .lk-login{max-width:420px!important}
        }
        /* Mobile */
        @media(max-width:520px){
          .lk-login-page{min-height:100dvh!important;padding:24px!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow-y:auto}
          .lk-login{width:100%!important;max-width:100%!important;border-radius:16px!important;padding:26px 22px!important;margin:0!important}
          .lk-login input{font-size:16px!important}
          .lk-login button{min-height:46px}
          .lk-login-logo{height:70px!important;margin-top:-15px!important;margin-left:0!important}
        }
        /* Small phones */
        @media(max-width:380px){
          .lk-login-page{padding:16px!important}
          .lk-login{padding:22px 18px!important;border-radius:14px!important}
          .lk-login-logo{height:60px!important}
        }
          {
         .lk-login-page{min-height:100dvh!important;padding:24px!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow-y:auto}
        .lk-login{width:calc(100% - 48px)!important;max-width:380px!important;border-radius:16px!important;padding:24px 20px!important;margin:0 auto!important}
          .lk-login input{font-size:16px!important}
          .lk-login button{min-height:44px}
        }
        @media(max-width:360px){.lk-login{padding:20px 14px!important}}
${motionCss(t)}`}</style>

      <Toast good text={toast && <span style={{ display: "flex", alignItems: "center", gap: 9 }}><Lock size={17} /> {toast}</span>} />

      <div className="lk-login" ref={card} style={{
        width: "100%", maxWidth: 420, background: "#fff", borderRadius: 20,
        border: `1px solid ${t.border}`, boxShadow: "0 24px 60px rgba(60,64,67,.16), 0 4px 16px rgba(60,64,67,.08)",
        padding: "36px 34px"
      }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, marginBottom: 10 }}>
          <img src="/logo.webp" alt="Bhaskar Silk Mills" style={{ height: 150, width: "auto", objectFit: "contain", display: "block", marginTop: "-30px" }} />
          <div style={{ fontWeight: 700, fontSize: 19, color: t.text, letterSpacing: "-.4px", marginTop: "-30px" }}>Bhaskar Employee Score</div>
        </div>
        <p style={{ margin: "0 0 20px", color: t.sub, fontSize: 13.5 }}>
          Welcome back — sign in to continue
        </p>

        <Expand open={!!err}>
          <div role="alert" style={{ scrollMarginTop: 90,
            background: `${t.danger}14`, color: t.danger, fontSize: 12.5,
            padding: "9px 12px", borderRadius: 8, marginBottom: 14
          }}>{err}</div>
        </Expand>

        <LoginLabel t={t} id="lk-login-id">Username or Email</LoginLabel>
        <LoginWrap icon={User} t={t}>
          <input id="lk-login-id" value={loginId} onChange={(e) => setLoginId(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && doLogin()}
            name="username" autoComplete="username" placeholder="username or you@company.com" style={field} />
        </LoginWrap>
        <LoginLabel t={t} id="lk-login-pw">Password</LoginLabel>
        <div style={{ position: "relative", margin: "6px 0 8px" }}>
          <Lock size={17} color={t.sub} style={{ position: "absolute", left: 14, top: 13 }} />
          <input id="lk-login-pw" ref={pwBox} name="password" autoComplete="current-password" value={loginPw} type={showPw ? "text" : "password"}
            onChange={(e) => setLoginPw(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && doLogin()}
            placeholder="••••••••" style={field} />
          <button onClick={() => setShowPw(!showPw)} aria-label={showPw ? "Hide password" : "Show password"} style={{
            position: "absolute", right: 2, top: 0, width: 42, height: "100%", display: "grid", placeItems: "center", padding: 0,
            border: "none", background: "transparent", cursor: "pointer", color: t.sub
          }}>
            {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "4px 0 8px" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: t.sub, cursor: "pointer" }}>
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)}
              style={{ accentColor: t.primary }} /> Remember me
          </label>
          <button onClick={() => { setToast("Please contact the Admin. The Admin can set a new password for you."); setTimeout(() => setToast(""), 6000); }}
            style={{
              border: "none", background: "transparent", color: t.primary, fontSize: 12.5,
              fontWeight: 600, cursor: "pointer"
            }}>Forgot password?</button>
        </div>

        <button onClick={doLogin} disabled={busy} style={{
          width: "100%", marginTop: 10, padding: "13px",
          border: "none", borderRadius: 10, background: t.primary, color: t.onPrimary, fontSize: 14.5,
          fontWeight: 600, cursor: busy ? "wait" : "pointer", display: "flex", justifyContent: "center",
          alignItems: "center", gap: 9
        }}>
          {busy && <ButtonSpin />}
          {busy ? "Signing in…" : "Sign in"}
        </button>
        {/* Fills in the username only. The password is never in the code: this repository and the site are public. */}
        <button className="lk-hover" onClick={() => { setErr(""); if (loginId.trim() !== "admin") { setLoginId("admin"); setLoginPw(""); } pwBox.current?.focus(); }} disabled={busy} style={{
          width: "100%", marginTop: 10, padding: "12px", border: `1px solid ${t.border}`, borderRadius: 10, background: t.card, color: t.text,
          fontSize: 14, fontWeight: 600, cursor: "pointer", display: "flex", justifyContent: "center", alignItems: "center", gap: 9
        }}>
          <Lock size={16} color={t.primary} /> Login as Admin
        </button>
        <div style={{ textAlign: "center", marginTop: 18, fontSize: 12, color: t.sub }}>
          Made by <b style={{ color: t.primary }}>Shivam Sengar</b>
        </div>
      </div>

    </div>
  );
}

/* ----------------------------------------------------------------
   MAIN APP
----------------------------------------------------------------- */
const NO_SCORES = { scope: "none" };
const fromServer = (r, token) => ({ ...r.user, token, see: r.see, systems: r.systems, adminPanel: r.adminPanel });

export default function App() {
  const [user, setUser] = useState(readLogin); // null = the login page
  const [mustChoose, setMustChoose] = useState(null); // logged in with a password from the Admin: an own one comes first
  const [note, setNote] = useState("");
  const lastUser = useRef(user?.username);
  chatLogin.token = loginToken = user?.token || ""; loginName = user?.username || ""; // before any effect below calls the server
  loginEnded = () => { dropLogin(); forgetSystems(); setNote("Your login has ended. Please log in again."); setUser(null); };
  const logIn = async (who, remember) => {
    const r = await api("access/me", {}, who.token);
    if (!r.ok) return r;
    const next = fromServer(r, who.token);
    if (lastUser.current && lastUser.current !== next.username) { setRows([]); dataVersion.current = ""; setLastUpdated(null); setDataError(false); setFDept([]); setFStatus([]); setFScore(""); setSearch(""); setDateRange({ start: null, end: null }); place.go({ tab: "home" }); } // nothing of the person before
    lastUser.current = next.username; forgetSystems(); keepLogin(next, remember); setNote(""); setMustChoose(null); setUser(next);
    return r;
  };
  const logOut = async () => { await api("logoutUser"); dropLogin(); location.assign("/"); };
  // What this person may do can change at any time. The server already knows; this brings the menu along.
  const refreshMe = async () => {
    const token = loginToken; if (!token) return;
    const r = await api("access/me"); if (!r.ok || token !== loginToken) return;
    const next = fromServer(r, token);
    setUser((u) => { if (!u || JSON.stringify(u) === JSON.stringify(next)) return u; keepLogin(next); forgetSystems(); return next; });
  };
  useEffect(() => {
    refreshMe();
    const seen = () => { if (!document.hidden) refreshMe(); };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, []);

  // Ensure proper mobile scaling even if index.html is missing the viewport tag.
  useEffect(() => {
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "viewport";
      document.head.appendChild(meta);
    }
    meta.content = "width=device-width, initial-scale=1, viewport-fit=cover";
  }, []);
  const [dark, setDark] = useState(false);
  const t = dark ? TOKENS.dark : TOKENS.light;
  setRagTheme(dark);
  const place = usePlace(), { tab, work } = place; // work: the open system
  const [correction, setCorrection] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [mini, setMini] = useState(() => { try { return localStorage.getItem("bsm-menu") === "mini"; } catch { return false; } }); // the menu as icons only
  const turnMini = (v) => { setMini(v); try { localStorage.setItem("bsm-menu", v ? "mini" : ""); } catch { /* only not remembered */ } };
  const navPlace = useRef(null); // where the menu mark last stood
  const [reportOpen, setReportOpen] = useState(false);

  // DATA from Node.js + MongoDB backend
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(!!user); // true until the first answer, so nobody sees empty numbers
  const [dataError, setDataError] = useState(false); // the first load failed: there is nothing to show yet

  // ---- NEW FEATURE STATE (additive, does not affect existing logic) ----
  const [lastUpdated, setLastUpdated] = useState(null);   // time of last data load
  const [refreshing, setRefreshing] = useState(false);    // manual refresh spinner
  const [density, setDensity] = useState("comfortable");  // table density toggle
  const [showTop, setShowTop] = useState(false);          // back-to-top button
  const [nowTick, setNowTick] = useState(Date.now());     // re-render "x min ago"

  const dataVersion = useRef("");                         // version of the rows already loaded
  const applyData = (r) => {
    if (!r.ok || !r.rows) return; // failed, or nothing changed since the last load
    const rs = r.rows.map(normalizeRow).filter((x) => x.name);
    dataVersion.current = r.version || "";
    setDoerLinks(rs); setRows(rs);
  };

  // Reusable loader used by initial load, auto-refresh, and the manual button.
  const refreshData = (manual = false) => {
    if (manual) setRefreshing(true);
    return api("getData", { fresh: true, version: dataVersion.current }).then((r) => {
      applyData(r); setDataError(!r.ok && !dataVersion.current);
      if (r.ok) setLastUpdated(Date.now()); // after a failure the old time stays, so old numbers never look new
      if (manual) setRefreshing(false);
    }).catch(() => { if (manual) setRefreshing(false); });
  };

  // Fetch data from backend when user logs in.
  useEffect(() => {
    if (!user || rows.length) return;
    setLoading(true);
    (async () => {
      const old = await readSaved(user.username); // the last visit's numbers, shown with their own time until the server answers
      if (old) { applyData(old); setLastUpdated(old.at); setLoading(false); setRefreshing(true); }
      const r = await api("getData", old ? { version: old.version } : {});
      applyData(r); setDataError(!r.ok && !old);
      if (r.ok) setLastUpdated(Date.now());
      setLoading(false); setRefreshing(false);
    })();
  }, [user?.username]);

  // 👇 NEW: unique employee list (name + dept + status) for the Employee Emails page
  const allEmployees = useMemo(() => {
    const map = {};
    rows.forEach((r) => { map[r.name] = { name: r.name, dept: r.dept, active: r.active }; });
    return Object.values(map).sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  // Every department present in the data (plus the known list), so the filter never misses one.
  // Case-insensitive: "Admin" and "ADMIN" show once, in upper case.
  const deptOptions = useMemo(() => {
    const set = new Set(DEPARTMENTS.map((d) => d.toUpperCase()));
    rows.forEach((r) => { const d = String(r.dept || "").trim(); if (d) set.add(d.toUpperCase()); });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rows]);

  // Auto-refresh every 5 minutes (fresh=true makes the server check for newer data; unchanged rows are not sent again)
  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => { refreshData(false); refreshMe(); }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [user]);

  // Tick every 30s so "Updated x min ago" stays current.
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  // Window scroll: show back-to-top, and load more employee rows near the bottom.
  useEffect(() => {
    const onScroll = () => {
      setShowTop(window.scrollY > 400);
      const nearBottom = window.innerHeight + window.scrollY >= document.body.offsetHeight - 250;
      if (nearBottom && tab === "emp") {
        setVisibleCount((c) => Math.min(c + STEP, sortedLenRef.current));
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [tab]);

  // A press anywhere outside the header menus closes them.
  useEffect(() => {
    const onPress = (e) => {
      const inside = e.target.closest?.(".lk-header-actions > div");
      const keep = (cls) => inside?.querySelector(cls);
      if (!keep(".lk-notification-pop")) setNotifOpen(false);
      if (!keep(".lk-report-pop")) setReportOpen(false);
      if (!keep(".lk-user-pop")) setUserMenu(false);
    };
    window.addEventListener("pointerdown", onPress);
    return () => window.removeEventListener("pointerdown", onPress);
  }, []);

  // Keyboard shortcut: "/" focuses search, "Esc" closes open menus.
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (e.key === "/" && tag !== "input" && tag !== "textarea" && tag !== "select") {
        e.preventDefault();
        const el = document.getElementById("lk-search-input");
        if (el) el.focus();
      }
      if (e.key === "Escape") { setSidebar(false); setNotifOpen(false); setReportOpen(false); setUserMenu(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Human-friendly "time ago" for the last-updated label.
  const timeAgo = (ts) => {
    if (!ts) return "—";
    const s = Math.floor((nowTick - ts) / 1000);
    if (s < 60) return "just now";
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    return `${h} hr ago`;
  };

  // Compute date range from actual data for DateRangePicker
  const dataDateRange = useMemo(() => {
    const nowY = new Date().getFullYear();
    const fallback = { min: new Date(nowY - 2, 0, 1), max: new Date() };
    if (!rows.length) return fallback;
    const dates = rows.map((r) => r.date).filter((d) => d instanceof Date && !isNaN(d) && d.getFullYear() >= 2020 && d.getFullYear() <= nowY + 1);
    if (!dates.length) return fallback;
    return {
      min: new Date(Math.min(...dates)),
      max: new Date(Math.max(...dates)),
    };
  }, [rows]);

  // filters
  const [fDept, setFDept] = useState([]);
  const [openDept, setOpenDept] = useState(null); // Department Score: row showing its rolled-out systems
  const [openDoer, setOpenDoer] = useState(null); // Employee Performance: row showing the work sheet by sheet
  const [groupsOpen, setGroupsOpen] = useState({ score: true, fms: tab.startsWith("fms-"), bot: tab.startsWith("bot-") }); // side menu: the pages under "Score" and "FMS"
  const [fmsQuestion, setFmsQuestion] = useState(null); // asked on the Ask FMS page, answered in the chat
  const [filtersOpen, setFiltersOpen] = useState(false); // phones only: the filters wait behind one button
  const [allSystemsOpen, setAllSystemsOpen] = useState(false); // Department Score: every department's systems together
  const [fStatus, setFStatus] = useState([]);
  const [fScore, setFScore] = useState(""); // "" = All Scores, otherwise a SCORE_BANDS id, or "custom"
  const [scoreMin, setScoreMin] = useState(""); // custom range: typed by the user, "" = no limit
  const [scoreMax, setScoreMax] = useState("");
  const [dateRange, setDateRange] = useState({ start: null, end: null });
  const [search, setSearch] = useState("");
  const [homeSearch, setHomeSearch] = useState(""); // Home: finds pages and systems, not people
  const [slideIn] = useState(tab === "home"); // the menu slides in once, when the dashboard starts on Home
  const [sort, setSort] = useState({ key: "score", dir: "desc" });
  const [visibleCount, setVisibleCount] = useState(25);
  const STEP = 25;
  const scrollRef = useRef(null);
  const sortedLenRef = useRef(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [selMonth, setSelMonth] = useState(null);
  const [selYear, setSelYear] = useState(null);
  const [scoringView, setScoringView] = useState("doer"); // Monthly tab dropdown
  const [scoreSort, setScoreSort] = useState({ key: "yearly", dir: "desc" }); // Score Summary column sort
  const openCorrection = () => setCorrection(true);
  const isAdmin = user && ["owner", "admin"].includes(String(user.role || "").toLowerCase()); // what may really be done is checked by the server

  // ---- Sheet -> MongoDB sync ("Sync Now", Admin only; runs on the server) ----
  const [sync, setSync] = useState(null);       // server sync status
  const [syncMsg, setSyncMsg] = useState("");   // toast text
  const syncPoll = useRef(null);
  const sayAboutSync = (text) => { setSyncMsg(text); setTimeout(() => setSyncMsg((m) => (m === text ? "" : m)), 6000); };
  const pollSync = (before) => {
    clearInterval(syncPoll.current);
    syncPoll.current = setInterval(async () => {
      const r = await api("syncStatus");
      if (!r.ok) return;
      setSync(r.status);
      if (!r.status.running) {
        clearInterval(syncPoll.current);
        const last = r.status.last;
        if (r.status.lastError) sayAboutSync(`Sync failed: ${r.status.lastError}`);
        else if (before && last?.finishedAt === before) sayAboutSync("Sync failed: the server stopped before it was finished. The old data is still there.");
        else { sayAboutSync(last?.unchanged ? "Sheet checked: nothing new, the dashboard is up to date" : `Sync complete · ${fmt(last?.rows || 0)} rows loaded`); refreshData(true); }
      }
    }, 3000);
  };
  const startSync = async () => {
    if (sync?.running) return;
    if (!isAdmin) return;
    const now = await api("syncStatus"), before = now.status?.last?.finishedAt;
    if (!window.confirm(`Sync now? This loads the latest data from the Google Sheet into the dashboard (about 1 minute).${before ? `\n\nLast sync: ${timeAgo(Date.parse(before))}` : ""}`)) return;
    const r = await api("syncSheet");
    if (!r.ok) { sayAboutSync(r.error || "Sync could not start."); return; }
    setSync(r.status);
    setSyncMsg(r.alreadyRunning ? "A sync is already running…" : "Sync started…");
    pollSync(before);
  };
  useEffect(() => {
    if (!user) return;
    api("syncStatus").then((r) => { if (r.ok) { setSync(r.status); if (r.status.running && isAdmin) pollSync(); } }); // everybody sees the time of the last sync on Home
    return () => clearInterval(syncPoll.current);
  }, [isAdmin, user?.username]);

  // ---- Active / Inactive of an employee (Admin only; the server checks it again) ----
  const [doers, setDoers] = useState(null), [doersError, setDoersError] = useState(""); // every doer of the sheet, Inactive too
  const [statusBusy, setStatusBusy] = useState("");
  const loadDoers = () => { setDoersError(""); return api("doers").then((r) => { if (r.ok) setDoers(r.list); else setDoersError(r.error || "The list could not be loaded."); }); };
  useEffect(() => { if (!isAdmin) setDoers(null); else if (tab === "doers") loadDoers(); }, [isAdmin, tab]);
  const setEmployeeStatus = async (name, status) => {
    if (statusBusy || !window.confirm(status === "Inactive"
      ? `Make ${name} Inactive?\n\nTheir scores leave the dashboard, the totals and the chat for everyone. You can make them Active again on the Doers List page. The Google Sheet is not changed.`
      : `Make ${name} Active?\n\nTheir scores will count on the dashboard for everyone.`)) return;
    setStatusBusy(name);
    const r = await api("setEmployeeStatus", { name, status });
    if (r.ok) await Promise.all([refreshData(), tab === "doers" && loadDoers()]);
    setStatusBusy("");
    sayAboutSync(r.ok ? `${name} is now ${status}` : `Not saved: ${r.error || "try again."}`);
  };
  const lastSyncText = sync?.last?.finishedAt ? `Last sync ${timeAgo(Date.parse(sync.last.finishedAt))}` : "Not synced yet";

  const dayKey = new Date(nowTick).toDateString(); // counted again when a new day starts
  const filtered = useMemo(
    () => filterRows(rows, { dept: fDept, status: fStatus, score: fScore, scoreMin, scoreMax, start: dateRange.start, end: dateRange.end, search }),
    [rows, fDept, fStatus, fScore, scoreMin, scoreMax, dateRange, search, dayKey]
  );

  // Per-person aggregation (rows are daily records) for table + leaderboard
  const empAgg = useMemo(() => {
    const list = aggregateEmployees(filtered);
    setRagRange(list.map((e) => e.score)); // calibrate RAG colors to actual range
    return list;
  }, [filtered]);

  // The dates of the opened doer's rows: the report then covers exactly the days of the table.
  const datesOfDoer = (name) => {
    const day = (d) => (d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : undefined);
    let a = null, b = null;
    for (const r of filtered) if (r.name === name) {
      if (!(r.date instanceof Date) || isNaN(r.date)) return { to: day(new Date()) }; // some rows have no date in the sheet: then all days up to today
      if (!a || r.date < a) a = r.date;
      if (!b || r.date > b) b = r.date;
    }
    return { from: day(a), to: day(b) };
  };
  const doerDates = useMemo(() => (openDoer ? datesOfDoer(openDoer) : {}), [filtered, openDoer]);
  const [doerCase, setDoerCase] = useState(null); // Leaderboard: the doer whose score or pending tasks are open
  const openCase = (row, tab) => setDoerCase({ row, tab, ...datesOfDoer(row.name) });
  const caseName = (r) => <button type="button" className="lk-doer lk-case-name" onClick={() => openCase(r, "tasks")} title={`Pending tasks of ${r.name}`}>{r.name}</button>;
  const caseWhy = (r) => <button type="button" className="lk-case-why lk-hover" onClick={() => openCase(r, "why")} title="Why this score?" aria-label={`Why is the score of ${r.name} ${r.score}?`}><CircleHelp size={18} aria-hidden="true" /></button>;

  const sorted = useMemo(() => {
    const arr = [...empAgg].sort((a, b) => {
      const av = a[sort.key], bv = b[sort.key];
      if (sort.key === "score") return byScore(av, bv, sort.dir) || a.name.localeCompare(b.name);
      if (typeof av === "string") return sort.dir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      return sort.dir === "asc" ? av - bv : bv - av;
    });
    return arr;
  }, [empAgg, sort]);

  useEffect(() => { setVisibleCount(25); if (scrollRef.current) scrollRef.current.scrollTop = 0; }, [fDept, fStatus, fScore, search, sort, dateRange]);

  const MONTHLY = useMemo(() => monthlyFrom(filtered), [filtered]);
  const YEARLY = useMemo(() => yearlyFrom(filtered), [filtered]);

  // Default the period selectors to the most recent available period.
  const activeMonthKey = selMonth || (MONTHLY.length ? MONTHLY[MONTHLY.length - 1].key : null);
  const activeYear = selYear || (YEARLY.length ? YEARLY[YEARLY.length - 1].year : null);

  // Match a row to a "YYYY-M" month key using its real "Month & Year" field first.
  const rowMonthKey = (r) => {
    const my = String(r.monthYear || "").match(/^(\d{1,2})\/(\d{4})$/);
    if (my) return `${+my[2]}-${+my[1] - 1}`;
    if (r.date instanceof Date && !isNaN(r.date)) return `${r.date.getFullYear()}-${r.date.getMonth()}`;
    return null;
  };
  // Resolve a row's year from its real "Year" field first.
  const rowYear = (r) => {
    let y = parseInt(String(r.year || "").trim(), 10);
    if (y >= 2000 && y <= 2100) return String(y);
    const my = String(r.monthYear || "").match(/\/(\d{4})$/);
    if (my) return my[1];
    if (r.date instanceof Date && !isNaN(r.date)) return String(r.date.getFullYear());
    return null;
  };

  const monthEmployees = useMemo(() => {
    if (!activeMonthKey) return [];
    return employeesFrom(filtered.filter((r) => rowMonthKey(r) === activeMonthKey));
  }, [filtered, activeMonthKey]);

  const yearEmployees = useMemo(() => {
    if (!activeYear) return [];
    return employeesFrom(filtered.filter((r) => rowYear(r) === String(activeYear)));
  }, [filtered, activeYear]);

  // Scoring View (Monthly tab dropdown): group filtered rows by the chosen key.
  const scoringData = useMemo(() => {
    const keyFns = {
      doer: (r) => r.name,
      dept: (r) => r.dept,
      week: (r) => periodLabel(r, "week"),
      month: (r) => periodLabel(r, "month"),
      year: (r) => periodLabel(r, "year"),
    };
    const keyFn = keyFns[scoringView] || keyFns.doer;
    const map = {};
    filtered.forEach((r) => {
      const k = keyFn(r);
      if (!k) return;
      const g = (map[k] ||= { label: k, planned: 0, actual: 0, onTime: 0, late: 0, pending: 0, scoreSum: 0, n: 0 });
      g.planned += r.planned; g.actual += r.actual; g.onTime += r.onTime;
      g.late += r.late; g.pending += r.pending; g.scoreSum += r.score; g.n++;
    });
    return Object.values(map)
      .map((g) => ({
        ...g, score: scoreOf(g),
        completion: g.planned ? +((g.actual / g.planned) * 100).toFixed(1) : 0
      }))
      .sort((a, b) => byScore(a.score, b.score));
  }, [filtered, scoringView]);

  // Score Summary page: each employee's avg score for their latest week, month, year.
  const scoreSummary = useMemo(() => {
    const byPerson = {};
    filtered.forEach((r) => {
      const p = (byPerson[r.name] ||= { name: r.name, dept: r.dept, rows: [] });
      p.rows.push(r);
      p.dept = r.dept;
    });
    const result = Object.values(byPerson).map((p) => ({ name: p.name, dept: p.dept, ...latestScores(p.rows) }));
    return result.sort((a, b) => byScore(a.yearly, b.yearly));
  }, [filtered]);


  // Sort Score Summary by the clicked column (name / dept / weekly / monthly / yearly).
  const scoreSummarySorted = useMemo(() => {
    const { key, dir } = scoreSort;
    const arr = [...scoreSummary];
    arr.sort((a, b) => {
      let av = a[key], bv = b[key];
      if (key === "name" || key === "dept") {
        return dir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
      }
      return byScore(av, bv, dir);
    });
    return arr;
  }, [scoreSummary, scoreSort]);

  // KPIs
  const kpis = useMemo(() => kpiTotals(filtered), [filtered]);


  // dept aggregation
  const deptAgg = useMemo(() => aggregateDepartments(filtered, empAgg), [filtered, empAgg]);

  // One doer per department: highest scorer list and lowest scorer list (separate reports).
  const scorerRows = (key) => deptAgg.filter((d) => d[key]).map((d) => ({ ...d[key], dept: d.dept }));
  const deptTopList = useMemo(() => scorerRows("top").sort((a, b) => b.score - a.score), [deptAgg]);
  const deptLowList = useMemo(() => scorerRows("low").sort((a, b) => a.score - b.score), [deptAgg]);

  const ranked = useMemo(() => [...empAgg].sort((a, b) => byScore(a.score, b.score)), [empAgg]);
  const scored = ranked.filter((r) => r.score != null), top10 = scored.slice(0, 10); // without planned work nobody is a top or bottom performer
  const [newLeader, leaderSeen] = useNewLeader(ranked, rows, !(fDept.length || fStatus.length || fScore || search || dateRange.start));
  const bottom10 = scored.slice(-10).reverse();
  const maxPending = Math.max(...empAgg.map((r) => r.pending), 1);

  // AI insights
  const insights = useMemo(() => {
    const out = [];
    if (deptAgg.length) {
      const worstPending = [...deptAgg].sort((a, b) => b.pending - a.pending)[0];
      out.push({ type: "warn", text: `${worstPending.dept} has the highest pending activities (${fmt(worstPending.pending)}).` });
      if (deptAgg[0].avg != null) out.push({ type: "good", text: `${deptAgg[0].dept} leads with the best (highest) average score of ${deptAgg[0].avg}.` });
    }
    if (top10[0]) out.push({ type: "good", text: `Best performer is ${top10[0].name} (${top10[0].dept}) with the highest score (${top10[0].score}).` });
    out.push({ type: kpis.completion >= 65 ? "good" : "warn", text: `Overall completion rate is ${kpis.completion}% across ${fmt(kpis.records)} activity records.` });
    if (kpis.inactive) out.push({ type: "warn", text: `${kpis.inactive} employees are not marked Active in the sheet. Review recommended.` });
    return out;
  }, [deptAgg, top10, kpis]);

  // The bell: checked again after every load and once an hour, a moment later so the page shows first.
  const [notices, setNotices] = useState(null), hour = Math.floor(nowTick / 36e5);
  useEffect(() => {
    if (!rows.length) return;
    let on = true;
    const id = setTimeout(async () => {
      const r = await api("syncStatus");
      if (on) setNotices(buildNotices(rows, { syncedAt: r.ok ? r.status?.last?.finishedAt : undefined }));
    }, 400);
    return () => { on = false; clearTimeout(id); };
  }, [rows, lastUpdated, hour]);
  const toCheck = (notices || []).filter((x) => x.level === "error" || x.level === "warn").length;
  const showPerson = (name) => { setNotifOpen(false); setSearch(name); if (tab !== "emp") place.go({ tab: "emp" }); };

  const visibleRows = sorted.slice(0, visibleCount);
  useEffect(() => { sortedLenRef.current = sorted.length; }, [sorted.length]);
  const onTableScroll = (e) => {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120 && visibleCount < sorted.length) {
      setVisibleCount((c) => Math.min(c + STEP, sorted.length));
    }
  };

  const see = user?.see || NO_SCORES, systemsOn = user?.systems || [];
  const mayGroup = { score: see.scope !== "none", fms: see.scope === "all" || systemsOn.some((s) => s.id !== "bot"), bot: isAdmin || systemsOn.some((s) => s.id === "bot") };
  const withScores = mayGroup.score && ["emp", "dept", "deptTop", "deptLow", "monthly", "yearly", "scores", "board"].includes(tab); // the other pages need no filters and score cards
  useEffect(() => { // an address that names a system: its name comes from the list
    if (!user || tab !== "systems" || !work || work.name) return;
    loadSystems(api).then((r) => { const id = /\/d\/([\w-]+)/.exec(work.fileUrl)[1], s = allSystems(r.groups).find((x) => x.fileUrl?.includes(id)); place.swap({ tab, type: place.type, work: s || null }); }).catch(() => place.swap({ tab }));
  }, [user?.username, tab, work]);
  const isBot = tab.startsWith("bot-"), isFms = tab.startsWith("fms-"), fmsExport = useRef(() => ({ title: "FMS Report", cols: ["FMS"], rows: [] })), erpExport = useRef(() => ({ title: "ERP", cols: ["ERP"], rows: [] }));
  // Build export columns + rows based on the CURRENT page (tab).
  const exportData = () => {
    if (isFms) return fmsExport.current();
    switch (tab) {
      case "dept":
        return {
          title: "Department Performance Report",
          cols: ["Rank", "Department", "Records", "Avg Score", "Pending", "Completion %", "On-Time %", "Late %"],
          rows: deptAgg.map((d, i) => [i + 1, d.dept, d.count, d.avg ?? "–", d.pending, d.completion + "%", d.onTimePct + "%", d.latePct + "%"]),
        };
      case "deptTop":
      case "deptLow": {
        const isTop = tab === "deptTop";
        const list = isTop ? deptTopList : deptLowList;
        return {
          title: isTop ? "Highest Scorer per Department" : "Lowest Scorer per Department",
          cols: ["Rank", "Name", "Department", "Score", "Planned", "Actual", "OnTime", "Late", "Pending"],
          rows: list.map((r, i) => [i + 1, r.name, r.dept, r.score ?? "–", r.planned, r.actual, r.onTime, r.late, r.pending]),
        };
      }
      case "monthly":
        return {
          title: "Monthly Analytics Report",
          cols: ["Month", "Score", "Activities Done", "Completion %"],
          rows: MONTHLY.map((m) => [m.month, m.score ?? "–", m.activities, m.completion + "%"]),
        };
      case "yearly":
        return {
          title: "Yearly Analytics Report",
          cols: ["Year", "Score", "Productivity %", "Activities Done"],
          rows: YEARLY.map((y) => [y.year, y.score ?? "–", y.productivity + "%", y.activities]),
        };
      case "erp":
        return erpExport.current();
      case "doers":
        return { title: "Doers List", cols: ["#", "Doer", "Department", "Status", "Status in the sheet"], rows: (doers || []).map((d, i) => [i + 1, d.name, d.dept, d.status, d.sheet]) };
      case "scores":
        return {
          title: "Score Summary Report",
          cols: ["Rank", "Name", "Weekly Score", "Monthly Score", "Yearly Score"],
          rows: scoreSummary.map((p, i) => [i + 1, p.name, p.weekly ?? "—", p.monthly ?? "—", p.yearly ?? "—"]),
        };
      case "board":
        return {
          title: "Leaderboard Report",
          cols: ["Rank", "Name", "Department", "Score"],
          rows: [...ranked].map((r, i) => [i + 1, r.name, r.dept, r.score ?? "–"]),
        };
      case "emp":
      default:
        return {
          title: "Employee Performance Report",
          cols: ["Rank", "Name", "Department", "Score", "Planned", "Actual", "OnTime", "Late", "Pending", "Status"],
          rows: sorted.map((r, i) => [i + 1, r.name, r.dept, r.score ?? "–", r.planned, r.actual, r.onTime, r.late, r.pending, r.active]),
        };
    }
  };
  // Inside the Android app, MainActivity exposes AndroidBridge (save to Downloads / print).
  const androidBridge = typeof window !== "undefined" ? window.AndroidBridge : null;
  const dl = (content, name, type) => {
    const blob = new Blob([content], { type });
    if (androidBridge) {
      const reader = new FileReader();
      reader.onload = () => androidBridge.saveFile(name, type.split(";")[0], String(reader.result).split(",")[1]);
      reader.readAsDataURL(blob);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  };
  const stamp = new Date().toISOString().slice(0, 10);
  const fileBase = () => (tab || "report");
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;"); // names come from the sheets

  const exportCSV = () => {
    const { cols, rows } = exportData();
    const csv = [cols.join(","), ...rows.map((r) => r.map((x) => (/[",\n]/.test(x) ? `"${String(x).replace(/"/g, '""')}"` : x)).join(","))].join("\n");
    dl(csv, `${fileBase()}_${stamp}.csv`, "text/csv;charset=utf-8");
  };
  const exportExcel = () => {
    const { cols, rows } = exportData();
    const head = `<tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>`;
    const body = rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1">${head}${body}</table></body></html>`;
    dl(html, `${fileBase()}_${stamp}.xls`, "application/vnd.ms-excel");
  };
  const exportJSON = () => {
    const { cols, rows } = exportData();
    const data = rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
    dl(JSON.stringify(data, null, 2), `${fileBase()}_${stamp}.json`, "application/json");
  };
  const exportPDF = () => {
    const { title, cols, rows } = exportData();
    const head = `<tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>`;
    const body = rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
    const doc = `<html><head><title>${title} — ${stamp}</title>
      <style>body{font-family:Arial,sans-serif;padding:30px;color:#202124}
      h1{font-size:20px;color:#1A73E8}p{color:#5F6368;font-size:12px}
      table{border-collapse:collapse;width:100%;margin-top:14px;font-size:11px}
      th{background:#1A73E8;color:#fff;padding:7px;text-align:left}
      td{border:1px solid #DADCE0;padding:6px}
      tr:nth-child(even) td{background:#F5F6F8}</style></head>
      <body><h1>${title}</h1><p>Generated ${new Date().toLocaleString()} · ${rows.length} rows · ${user.fullName} (${user.role})</p>
      <table>${head}${body}</table>`;
    if (androidBridge) { androidBridge.printHtml(`${title} ${stamp}`, `${doc}</body></html>`); return; }
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`${doc}
      <script>window.onload=()=>{window.print()}<\/script></body></html>`);
    w.document.close();
  };
  const exportPrint = () => (androidBridge ? exportPDF() : window.print());

  const REPORTS = [
    { label: "PDF Report", desc: "Print-ready document", icon: FileText, color: t.danger, fn: exportPDF },
    { label: "Excel (.xls)", desc: "Open in Excel / Sheets", icon: FileSpreadsheet, color: t.success, fn: exportExcel },
    { label: "CSV Data", desc: "Comma-separated values", icon: Download, color: t.primary, fn: exportCSV },
    { label: "JSON Export", desc: "For developers / API", icon: FileJson, color: t.warning, fn: exportJSON },
    { label: "Print / Screenshot", desc: "Current dashboard view", icon: Printer, color: t.sub, fn: exportPrint },
  ];

  const ALL_PAGES = [
    { id: "home", label: "Home", icon: HomeIcon },
    { id: "emp", label: "Employee Performance", icon: Users, group: "score" },
    ...(isAdmin ? [{ id: "doers", label: "Doers List", icon: UserCheck, group: "score" }] : []),
    { id: "dept", label: "Department Score", icon: Building2, group: "score" },
    { id: "deptTop", label: "Dept Highest Scorer", icon: TrendingUp, group: "score", sub: true },
    { id: "deptLow", label: "Dept Lowest Scorer", icon: TrendingDown, group: "score", sub: true },
    { id: "monthly", label: "Monthly Analytics", icon: CalendarDays, group: "score" },
    { id: "yearly", label: "Yearly Analytics", icon: CalendarRange, group: "score" },
    { id: "scores", label: "Score Summary", icon: Award, group: "score" },
    { id: "board", label: "Leaderboard", icon: Trophy, group: "score" },
    ...FMS_PAGES.map(([id, label], i) => ({ id, label, icon: FMS_ICONS[i], hue: FMS_HUES[i], group: "fms" })),
    { id: "systems", label: "All Systems", icon: Layers },
    { id: "form", label: "Employee Form", icon: FileText, form: true, href: "https://script.google.com/a/macros/bhaskarsilkmills.in/s/AKfycbxnMo8AIgEizuCRtoH4bQdza-nFcepsfgn7ayu-u7tdC1ozbwyr6O7oZW9iNz5ZQBxk/exec" },
    { id: "survey", label: "Customer Survey", icon: FileSpreadsheet, form: true },
    { id: "correction", label: "Correction", icon: Wrench, form: true },
    ...BOT_PARTS.map(({ id, label }) => ({ id, label, icon: BOT_LOOK[id][0], hue: BOT_LOOK[id][1], group: "bot" })),
    ...(isAdmin ? [
      { id: "a-home", label: "Overview", icon: LayoutDashboard, admin: true },
      { id: "a-users", label: "Users", icon: Users, admin: true },
      { id: "a-roles", label: "Roles & Permissions", icon: ShieldCheck, admin: true },
      { id: "a-systems", label: "Systems Master", icon: Layers, admin: true },
      { id: "a-activity", label: "Activity Log", icon: History, admin: true },
      { id: "emails", label: "Employee Emails", icon: Mail, admin: true },
      { id: "erp", label: "ERP Production", icon: Factory, admin: true },
      { id: "connectors", label: "Connectors", icon: Plug, admin: true },
    ] : []),
  ];
  // Only the pages this person may open. The server refuses the rest too.
  const NAV = ALL_PAGES.filter((n) => mayGroup[n.group] ?? true), allowed = NAV.some((n) => n.id === tab);

  // ---- Home ----
  const toPage = (id, before) => ({ href: addressOf({ tab: id, type: "", work: null }), open: () => { before?.(); place.go({ tab: id }); window.scrollTo(0, 0); } });
  const homeLinks = {
    score: toPage("emp", () => setSort({ key: "score", dir: "desc" })), pending: toPage("emp", () => setSort({ key: "pending", dir: "desc" })), done: toPage("dept"), people: toPage(isAdmin ? "doers" : "emp"),
  };
  const homePages = tab !== "home" ? [] : [
    ["emp", "Score", "Department and employee scores", "Performance", "score", Gauge, "employee performance leaderboard monthly yearly department summary"], [FMS_PAGES[0][0], "FMS", "Track each work flow", "Performance", "fms", Workflow, "flow stages late jobs"],
    ["systems", "All Systems", "Every system in one list", "Work", "systems", Layers, "checklist pms"], ["form", "Employee Form", "Rate skills and add feedback", "Work", "form", FileText], ["survey", "Customer Survey", "Record customer feedback", "Work", "survey", FileSpreadsheet],
    ["correction", "Correction", "Add or see system requests", "Work", "correction", Wrench], [BOT_PARTS[0].id, "Marketing Automation Bot", "Open the marketing bot", "Work", "bot", Bot, "whatsapp crm campaigns"],
    ["erp", "ERP Production", "Production data from ERP", "Admin", "erp", Factory], ["emails", "Employee Emails", "Add missing email addresses", "Admin", "emails", Mail], ["a-users", "User Management", "Add users and set access", "Admin", "slate", UserPlus, "admin panel roles permissions"], ["connectors", "Connectors", "Manage connected apps", "Admin", "connectors", Plug],
  ].filter(([id]) => NAV.some((n) => n.id === id)).map(([id, label, text, group, hue, icon, words]) => ({ id, label, text, group, icon, words, wide: id === "emp", colour: HUES[NAV_HUES[hue] || hue][dark ? 1 : 0], ...(id === "correction" ? { open: openCorrection } : toPage(id)) }));

  if (mustChoose) return <ChangePassword t={TOKENS.light} name={mustChoose.fullName || mustChoose.username} onCancel={() => setMustChoose(null)} onSave={async (current, next) => {
    const r = await api("changePassword", { current, next }, mustChoose.token);
    return r.ok ? logIn(mustChoose, mustChoose.remember) : r;
  }} />;
  if (!user) return <LoginPage key={note} note={note} onLogin={logIn} onChoose={setMustChoose} />;

  if (loading && tab !== "home") return <LoadingPage t={t} />;

  // Renders an Employee-Performance-style table for a given list (period-scoped).
  const empDetailTable = (list) => (
    <div className="lk-scroll" style={{ overflowX: "auto" }}>
      <table className="lk-named lk-persons" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead><tr>
          {["Rank", "Employee", "Department", "Score", "Planned", "Actual", "On-Time", "Late", "Pending", "Status"].map((h, i) => (
            <th key={h} style={{
              padding: "11px 12px", textAlign: i >= 3 && i <= 8 ? "right" : "left",
              fontSize: 12, fontWeight: 600, color: t.header, position: "sticky", top: 0,
              background: t.hover, whiteSpace: "nowrap"
            }}>{h}</th>
          ))}
        </tr></thead>
        <SlideRows order={list.map((r) => r.id).join("|")}>
          {list.length === 0 && (
            <tr><td colSpan={10} style={{ padding: "24px", textAlign: "center", color: t.sub }}>No employee data for this period.</td></tr>
          )}
          {list.map((r, i) => (
            <tr key={r.id} className="lk-row" style={{ borderTop: `1px solid ${t.border}` }}
              onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
              <td className="rank-cell">{r.score == null ? "–" : i + 1}</td>
              <td className="name-cell" title={r.name}><DoerName name={r.name} /><small className="lk-dept-sub">{r.dept}</small></td>
              <td style={{ padding: "11px 12px", color: t.sub }}>{r.dept}</td>
              <td style={{
                padding: "11px 12px", textAlign: "right", fontWeight: 600,
                background: scoreBg(r.score), color: scoreColor(r.score)
              }}><Score value={r.score} /></td>
              <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(r.planned)}</td>
              <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(r.actual)}</td>
              <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(r.onTime)}</td>
              <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(r.late)}</td>
              <td style={{ padding: "11px 12px", textAlign: "right", background: pendingBg(r.pending, Math.max(...list.map(x => x.pending), 1)) }}>{fmt(r.pending)}</td>
              <td style={{ padding: "11px 12px" }}>
                <span style={{
                  padding: "3px 9px", borderRadius: 20, fontSize: 11.5, fontWeight: 600,
                  background: r.active === "Active" ? `${t.success}22` : `${t.sub}22`,
                  color: r.active === "Active" ? t.success : t.sub
                }}>{r.active}</span>
              </td>
            </tr>
          ))}
        </SlideRows>
      </table>
    </div>
  );

  // Pill-style period selector buttons.
  const periodPicker = (options, activeKey, onPick, labelOf, keyOf) => (
    <div className="lk-period-picker" style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
      {options.map((o) => {
        const k = keyOf(o), on = String(k) === String(activeKey);
        return (
          <button key={k} onClick={() => onPick(k)} style={{
            padding: "6px 13px", borderRadius: 20,
            border: `1px solid ${on ? t.primary : t.border}`, cursor: "pointer", fontSize: 12.5,
            fontWeight: on ? 600 : 500, background: on ? `${t.primary}14` : t.card,
            color: on ? t.primary : t.text, whiteSpace: "nowrap"
          }}>{labelOf(o)}</button>
        );
      })}
    </div>
  );

  return (
    <DataStamp.Provider value={rows}><TableSort.Provider value={{ t, sort, setSort }}>
    <div className={mini ? "lk-mini" : undefined} style={{
      minHeight: "100vh", width: "100%", maxWidth: "100vw", overflowX: "hidden",
      background: dark
        ? "radial-gradient(1200px 700px at 80% -5%, rgba(138,180,248,.06), transparent 60%), " + t.bg
        : "radial-gradient(1200px 700px at 80% -5%, rgba(26,115,232,.05), transparent 60%), " + t.bg,
      color: t.text,
      fontFamily: "'Inter','Google Sans','Segoe UI',Roboto,system-ui,sans-serif",
      transition: "background .35s cubic-bezier(.4,0,.2,1)", WebkitFontSmoothing: "antialiased"
    }}>
      <style>{`
        
        *{box-sizing:border-box}
        html,body,#root{margin:0;padding:0;width:100%;max-width:100%;overflow-x:hidden}
        input,button{font-family:inherit}
        button{transition:background .2s ease,color .2s ease,transform .12s ease,box-shadow .2s ease,opacity .2s ease}
        button:active{transform:scale(.97)}
        .lk-field:focus{box-shadow:0 0 0 3px ${t.primary}33!important;border-color:${t.primary}!important}
        ::selection{background:${t.primary}33}
        ::-webkit-scrollbar{width:10px;height:10px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${t.border};border-radius:10px;border:2px solid transparent;background-clip:padding-box}
        ::-webkit-scrollbar-thumb:hover{background:${t.sub}}
        .lk-scroll{scrollbar-width:thin;scrollbar-color:${t.border} transparent}
        .lk-scroll::-webkit-scrollbar{width:10px;height:10px}
        .lk-scroll::-webkit-scrollbar-track{background:transparent}
        .lk-scroll::-webkit-scrollbar-thumb{background:${t.border};border-radius:10px;border:2px solid transparent;background-clip:padding-box}
        .lk-scroll::-webkit-scrollbar-thumb:hover{background:${t.primary}}
      .lk-scroll thead th{position:sticky;top:0;z-index:2;backdrop-filter:blur(6px)}
        @media(max-width:860px){.lk-scroll thead th{top:0!important;z-index:20!important}}
        /* Tables scroll inside their own box so the header row stays fixed */
        .lk-scroll{max-height:70vh;overflow-y:auto;overscroll-behavior-y:contain}
        @media(max-width:860px){.lk-scroll{max-height:68dvh}}
        .lk-scroll .lk-scroll{max-height:none;overflow-y:visible}
        /* Darker table headers (all tables) */
        .lk-scroll thead th,.lk-score-table thead th{background:${dark ? "#44474C" : "#3C4043"}!important;color:${dark ? "#D4AF37" : "#FFFFFF"}!important;font-weight:700!important;border-bottom:none!important}
        .lk-row{transition:background .15s ease}
        /* UI upgrade: subtle table zebra + crisper hover */
        .lk-scroll tbody tr:nth-child(even){background:${dark ? "rgba(255,255,255,.015)" : "rgba(60,64,67,.012)"}}
        .lk-scroll tbody tr:hover{background:${t.hover}!important}
        /* UI upgrade: nav items get a smooth slide on hover */
        .lk-nav-item{transition:background var(--lk-fast) ease,color var(--lk-fast) ease,padding-left var(--lk-fast) ease}
        .lk-mobtog{display:none}
        .lk-header-actions{min-width:0}
        .lk-panel,.lk-kpi-card,.lk-chart-grid,.lk-ai-grid{min-width:0}
        .lk-panel-body{min-width:0}
        .lk-scroll{max-width:100%;overflow-x:auto!important;-webkit-overflow-scrolling:touch;overscroll-behavior-inline:contain}
        .lk-scroll table{min-width:max-content}
        .lk-chart-grid > *, .lk-ai-grid > *{min-width:0}
        .lk-period-picker{max-width:100%;overflow-x:auto;flex-wrap:nowrap!important;padding-bottom:3px;scrollbar-width:none}
        .lk-period-picker::-webkit-scrollbar{display:none}
        /* NEW: table density toggle */
        .lk-density-compact table td, .lk-density-compact table th{padding-top:5px!important;padding-bottom:5px!important;font-size:12px!important}
        .lk-density-compact .lk-row td{padding-top:5px!important;padding-bottom:5px!important}

        .lk-side-toggle,.lk-side-user button{display:grid;place-items:center;width:36px;height:36px;flex:none;padding:0;border:none;border-radius:9px;background:transparent;color:${t.sub};cursor:pointer}
        .lk-side-toggle{position:relative;z-index:1;align-self:flex-end;margin:-10px -4px 0 0}
        .lk-side-toggle:hover,.lk-side-user button:hover{background:${t.hover};color:${t.text}}
        .lk-side-user{position:sticky;bottom:-20px;display:flex;align-items:center;gap:8px;margin:10px -14px -20px;padding:12px 14px;border-top:1px solid ${t.border};background:${t.card}}
        .lk-side-face{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:50%;background:${t.primary};color:${t.onPrimary};font-weight:600;font-size:13px}
        .lk-side-name{flex:1;min-width:0}.lk-side-name strong,.lk-side-name small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}.lk-side-name small{width:max-content;max-width:100%;margin-top:2px;padding:1px 8px;border-radius:12px;background:${t.primary}1A;color:${t.primary};font-size:11px;font-weight:600}
        @media(max-width:860px){.lk-side-toggle{display:none}}
        @media(min-width:861px){
          .lk-mini .lk-sidebar{width:72px!important;padding:16px 10px!important}
          .lk-mini .lk-maincol{margin-left:72px!important}
          .lk-mini .lk-header{left:72px!important}
          .lk-mini .lk-sidebar>img,.lk-mini .lk-side-note,.lk-mini .lk-side-name,.lk-mini .lk-nav-arrow,.lk-mini .lk-nav-item>span:not(.lk-nav-tile){display:none!important}
          .lk-mini .lk-nav-item,.lk-mini .lk-nav-item:hover{justify-content:center;gap:0!important;padding:7px 0!important;font-size:0!important}
          .lk-mini .lk-nav-title{height:1px;padding:0;margin:8px 4px;overflow:hidden;font-size:0}
          .lk-mini .lk-side-toggle{align-self:center;margin:0}
          .lk-mini .lk-side-user{flex-direction:column;bottom:-16px;margin:auto -10px -16px;padding:10px 0}
        }
        /* Sidebar becomes an off-canvas drawer on tablet/mobile. */
  @media(max-width:860px){
          .lk-sidebar{position:fixed!important;z-index:60!important;height:100dvh!important;width:min(280px,86vw)!important;transform:translateX(-110%);transition:transform .32s cubic-bezier(.4,0,.2,1);box-shadow:0 18px 50px rgba(0,0,0,.28)}
          .lk-sidebar.open{transform:none!important}
          .lk-maincol{margin-left:0!important;padding-top:0!important;width:100%!important}
         .lk-header{position:static!important;top:auto!important;left:auto!important;right:auto!important;width:100%!important;min-height:58px;flex-wrap:wrap!important}
          .lk-titlebar{position:static!important;top:auto!important;background:transparent!important}
          .lk-desk{display:none!important}
          .lk-mobtog{display:grid!important;place-items:center;flex:0 0 36px;width:36px;height:36px;border-radius:9px!important;background:${t.hover}!important}
        }

        /* Tablet */
        @media(max-width:900px){
          .lk-kpis{grid-template-columns:repeat(2,minmax(0,1fr))!important}
          .lk-chart-grid{grid-template-columns:minmax(0,1fr)!important}
          .lk-main{padding:16px 18px 24px!important}
          .lk-titlebar{padding:18px 18px 6px!important}
          .lk-panel-head{padding:14px 16px!important}
          .lk-panel-body{padding:16px!important}
        }

        /* Date-range popover: keep it inside the viewport. */
        @media(max-width:680px),(max-width:950px) and (max-height:500px){
          .lk-daterange-pop{position:fixed!important;left:10px!important;right:10px!important;top:68px!important;width:auto!important;max-width:none!important;max-height:calc(100dvh - 82px)!important;overflow-y:auto!important;flex-direction:column!important;flex-wrap:nowrap!important;gap:10px!important;padding:12px!important}
          .lk-daterange-pop > div:first-child{width:100%;min-width:0!important;border-right:none!important;border-bottom:1px solid ${t.border};padding-right:0!important;padding-bottom:8px!important;flex-direction:row!important;flex-wrap:nowrap!important;overflow-x:auto!important}
          .lk-daterange-pop > div:first-child button{white-space:nowrap;flex:0 0 auto}
          .lk-daterange-pop > div:nth-child(2){width:100%!important}
          .lk-calendar-pair{display:grid!important;grid-template-columns:repeat(2,minmax(188px,1fr))!important;overflow-x:auto!important;padding-bottom:4px}
          .lk-calendar{width:100%!important}
          .lk-date-actions{position:sticky;bottom:-12px;background:${t.card};padding:10px 0 2px}
        }

        /* Mobile */
        @media(max-width:640px){
          html{font-size:15px}
          body{min-width:0;touch-action:manipulation}
          .lk-header{padding:10px 12px!important;gap:8px!important}
          .lk-header-actions{margin-left:auto!important;gap:7px!important;flex:0 0 auto}
          .lk-header-actions > button,.lk-header-actions > div > button{min-width:36px;min-height:36px}
          .lk-search{order:10!important;flex:1 0 100%!important;max-width:none!important;width:100%!important;padding:9px 12px!important}
          .lk-search input{font-size:16px!important}
          .lk-search kbd{display:none!important}
          .lk-titlebar{padding:14px 12px 6px!important;gap:12px!important;align-items:flex-start!important}
          .lk-title-copy{width:100%}
          .lk-title-copy p{line-height:1.45}
          .lk-filters{width:100%!important;display:grid!important;grid-template-columns:1fr!important;gap:8px!important}
          .lk-filters > *{width:100%!important;min-width:0!important;max-width:none!important}
          .lk-filters > span{justify-content:flex-start!important}
          .lk-filters > button,.lk-multiselect > button,.lk-date-picker > button{width:100%!important;min-height:44px;justify-content:center!important}
          .lk-multiselect{min-width:0!important;width:100%!important}
          .lk-multiselect-menu{left:0!important;right:auto!important;width:min(280px,calc(100vw - 24px))!important;max-height:min(360px,65dvh)!important;overflow:auto!important}
          .lk-date-picker{width:100%!important}
          .lk-date-button{width:100%!important;justify-content:center!important}
          .lk-main{padding:12px 12px 24px!important;gap:14px!important}
          .lk-kpis{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important}
          .lk-kpi-card{padding:14px!important;border-radius:14px!important;gap:8px!important}
          .lk-kpi-card:hover{transform:none!important}
          .lk-kpi-val{font-size:clamp(20px,7vw,26px)!important}
          .lk-ai-grid{grid-template-columns:minmax(0,1fr)!important}
          .lk-panel{border-radius:14px!important}
          .lk-panel-head{padding:13px 14px!important}
          .lk-panel-body{padding:12px!important}
          .lk-panel-head h3{font-size:14px!important;line-height:1.35}
          .lk-chart-grid{gap:14px!important}
         .lk-scroll{margin:0 -12px;padding:0 12px;overflow-x:auto!important;-webkit-overflow-scrolling:touch}
          .lk-scroll table{font-size:12px!important}
          .lk-scroll th,.lk-scroll td{padding:9px 8px!important;white-space:nowrap}
          h1{font-size:19px!important}
          .lk-export-label{display:none!important}
          .lk-updated{display:none!important}
          .lk-report-pop,.lk-notification-pop,.lk-user-pop{position:fixed!important;left:10px!important;right:10px!important;top:62px!important;width:auto!important;max-height:calc(100dvh - 76px)!important;overflow-y:auto!important}
          .lk-modal-backdrop{padding:10px!important;align-items:end!important}
          .lk-admin-modal{max-width:none!important;max-height:92dvh!important;overflow-y:auto!important;border-radius:18px 18px 0 0!important;padding:18px!important}
          .lk-admin-selects{flex-direction:column!important}
          .lk-modal-actions{display:grid!important;grid-template-columns:1fr 1fr!important}
          .lk-modal-actions button{width:100%!important;min-height:44px}
          .lk-back-top{right:12px!important;bottom:12px!important;width:42px!important;height:42px!important}
        }

        /* Small phones */
        @media(max-width:460px){
          .lk-header-actions{gap:4px!important}
          .lk-header-actions > div:nth-of-type(1){display:none!important}
          .lk-panel-body{padding:11px!important}
          .lk-scroll{margin:0 -11px;padding:0 11px}
          .lk-calendar-pair{grid-template-columns:1fr!important;overflow:visible!important}
          .lk-calendar{min-width:0!important}
          .lk-date-actions{display:grid!important;grid-template-columns:1fr 1fr!important}
          .lk-date-actions button{width:100%!important}
        }

        @media(max-width:360px){
          .lk-main,.lk-titlebar,.lk-header{padding-left:9px!important;padding-right:9px!important}
          .lk-header-actions button{padding:0!important}
          .lk-header-actions .lk-user-pop button{width:100%!important;height:auto!important;min-height:44px!important;padding:12px 16px!important}
          .lk-kpi-card{padding:13px!important}
        }
        .lk-score-table-wrap {
  width: 100%;
  overflow-x: auto;
  overflow-y: visible;
  -webkit-overflow-scrolling: touch;
}

.lk-score-table {
  width: 100%;
  min-width: 720px;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
  font-size: 13px;
}

.lk-score-table thead th {
  position: sticky;
  top: 0;
  z-index: 20;
  padding: 11px 12px;
  background: #f1f3f4;
  color: #5f6368;
  font-size: 12px;
  font-weight: 700;
  text-align: left;
  white-space: nowrap;
  border-bottom: 2px solid #dadce0;
}

.lk-score-table thead th.num-head {
  text-align: right;
}

.lk-score-table tbody td {
  padding: 11px 12px;
  border-top: 1px solid #dadce0;
  vertical-align: middle;
}

.lk-score-table .rank-cell {
  text-align: left;
  font-weight: 600;
}

.lk-score-table .name-cell {
  text-align: left;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lk-score-table .score-cell,
.lk-score-table .num-cell {
  text-align: right;
  white-space: nowrap;
}

@media (max-width: 680px) {
  .lk-score-table {
    min-width: 720px;
  }

  .lk-score-table thead th,
  .lk-score-table tbody td {
    padding: 10px;
  }
}
${motionCss(t)}`}</style>

      {/* SIDEBAR */}
      <aside className={`lk-sidebar ${sidebar ? "open" : ""}${slideIn ? " hm-slide" : ""}`} style={{
        width: 256, background: t.card, borderRight: `1px solid ${t.border}`,
        padding: "20px 14px", display: "flex", flexDirection: "column", gap: 4,
        position: "fixed", left: 0, top: 0, height: "100vh",
        overflowY: "auto", overflowX: "hidden", zIndex: 45,
        WebkitOverflowScrolling: "touch"
      }}>
        <button className="lk-drawer-close" onClick={() => setSidebar(false)} aria-label="Close menu"><MenuIcon open={sidebar} /></button>
        <button type="button" className="lk-side-toggle" onClick={() => turnMini(!mini)} aria-label={mini ? "Show the whole menu" : "Show only icons"} title={mini ? "Show the whole menu" : "Show only icons"}>{mini ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
        <img src="/logo.webp" alt="Bhaskar Silk Mills" style={{ height: 170, width: "auto", objectFit: "contain", display: "block", margin: "-40px 0 -46px" }} />
        {(() => {
          const toneOf = (n) => HUES[n.hue || NAV_HUES[n.id]][dark ? 1 : 0];
          const tile = (Icon, tone, size, solid) => (
            <span className="lk-nav-tile" aria-hidden="true" style={{
              width: size, height: size, borderRadius: size > 26 ? 9 : 7,
              background: solid ? tone : `${tone}${dark ? "26" : "1A"}`, color: solid ? (dark ? "#202124" : "#FFFFFF") : tone
            }}><Icon size={Math.round(size * .58)} strokeWidth={2.1} /></span>
          );
          const title = (x) => <div className="lk-nav-title" style={{ color: t.sub, borderColor: t.border }}>{x}</div>;
          const item = (n, i) => {
            const on = tab === n.id, tone = toneOf(n);

            return (
              <button
                key={n.id}
                title={mini ? n.label : undefined}
                aria-current={on ? "page" : undefined}
                onClick={() => {
                  setSidebar(false);
                  setNotifOpen(false);
                  if (n.id === "correction") { openCorrection(); return; } // opens over the dashboard
                  // Normal dashboard tabs
                  place.go({ tab: n.id });
                }}
                className={`lk-nav-item${n.sub ? " lk-nav-sub" : n.group ? " lk-nav-in" : ""}`}
                style={{
                  "--i": i,
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  gap: n.group ? 10 : 12,
                  padding: n.sub ? "6px 8px 6px 44px" : n.group ? "6px 8px 6px 20px" : "7px 10px",
                  border: "none",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontSize: n.sub ? 12.5 : n.group ? 13 : 13.5,
                  fontWeight: on ? 600 : 500,
                  textAlign: "left",
                  background: on ? `${tone}${dark ? "24" : "17"}` : "transparent",
                  color: t.text
                }}
                onMouseEnter={(e) => {
                  if (!on) e.currentTarget.style.background = t.hover;
                }}
                onMouseLeave={(e) => {
                  if (!on) e.currentTarget.style.background = "transparent";
                }}
              >
                {on && <NavMark place={navPlace} color={tone} />}

                {n.sub && (
                  <span style={{
                    position: "absolute", left: 32, top: -4, bottom: "50%", width: 9,
                    borderLeft: `1.5px solid ${t.border}`, borderBottom: `1.5px solid ${t.border}`,
                    borderBottomLeftRadius: 6
                  }} />
                )}
                {tile(n.icon, tone, n.sub ? 24 : n.group ? 26 : 30, on || !n.group)}
                {n.label}
              </button>
            );
          };
          const group = (id, label, Icon) => {
            const open = groupsOpen[id], inside = NAV.some((n) => n.id === tab && n.group === id), marked = inside && !open, tone = toneOf({ id }); // folded: the group shows where you are
            return <Fragment key={id}>
              <button className="lk-nav-item" title={mini ? label : undefined} onClick={() => setGroupsOpen({ ...groupsOpen, [id]: !open })} aria-expanded={open} style={{
                display: "flex", alignItems: "center", gap: 12, padding: "7px 10px", border: "none", borderRadius: 10, cursor: "pointer",
                fontSize: 13.5, fontWeight: inside ? 600 : 500, textAlign: "left",
                background: marked ? `${tone}${dark ? "24" : "17"}` : "transparent", color: t.text
              }}
                onMouseEnter={(e) => { if (!marked) e.currentTarget.style.background = t.hover; }}
                onMouseLeave={(e) => { if (!marked) e.currentTarget.style.background = "transparent"; }}>
                {tile(Icon, tone, 30, true)} <span style={{ lineHeight: 1.25 }}>{label}</span>
                <ChevronDown className="lk-nav-arrow" size={16} color={t.sub} style={{ marginLeft: "auto", flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform var(--lk-base) var(--lk-move)" }} />
              </button>
              <Expand open={open}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>{NAV.map((n, i) => n.group === id && item(n, i))}</div>
              </Expand>
            </Fragment>;
          };
          return <>
            {item(NAV[0], 0)}
            {NAV.some((n) => /score|fms/.test(n.group)) && title("Analytics")}
            {mayGroup.score && group("score", "Score", Gauge)}
            {mayGroup.fms && group("fms", "FMS", Workflow)}
            {title("Forms")}
            {NAV.map((n, i) => n.form && item(n, i))}
            {title("Systems")}
            {NAV.map((n, i) => n.id === "systems" && item(n, i))}
            {mayGroup.bot && group("bot", "Marketing Automation Bot", Bot)}
            {isAdmin && title("Admin")}
            {NAV.map((n, i) => n.admin && item(n, i))}
          </>;
        })()}
        <div className="lk-side-note" style={{
          marginTop: "auto", padding: 13, borderRadius: 12, background: t.hover,
          fontSize: 11.5, color: t.sub, lineHeight: 1.5
        }}>
          <span style={{
            display: "inline-flex", width: 7, height: 7, borderRadius: "50%",
            background: t.success, marginRight: 6, verticalAlign: "middle"
          }} />
          Live · Database, auto-refresh every 5 min.

        </div>
        <div className="lk-side-note" style={{
          marginTop: 10, padding: 13, borderRadius: 12, background: t.hover,
          fontSize: 11.5, color: t.sub, lineHeight: 1.5
        }}>
          © 2026 Bhaskar Silk Mills Pvt. Ltd. All Rights Reserved.
          <div style={{ marginTop: 6, fontWeight: 600, color: t.primary }}>Made by Shivam Sengar</div>
        </div>
        <div className="lk-side-user">
          <span className="lk-side-face" aria-hidden="true">{(user.fullName || user.username).charAt(0).toUpperCase()}</span>
          <span className="lk-side-name"><strong>{user.fullName || user.username}</strong><small>{user.role}</small></span>
          <button type="button" onClick={(e) => switchTheme(e.currentTarget, () => setDark(!dark))} aria-label={dark ? "Light mode" : "Dark mode"} title={dark ? "Light mode" : "Dark mode"}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
          <button type="button" onClick={logOut} aria-label="Log out" title="Log out"><LogOut size={17} /></button>
        </div>
      </aside>
      <Reveal open={sidebar} ms={250}><div className="lk-backdrop" onClick={() => setSidebar(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", backdropFilter: "blur(2px)", zIndex: 55 }} /></Reveal>

      {/* MAIN */}
      <div className="lk-maincol" style={{
        display: "flex", flexDirection: "column", minWidth: 0,
        marginLeft: 256, paddingTop: 57
      }}>
        {/* TOPBAR */}
        <header className="lk-header" style={{
          display: "flex", alignItems: "center", gap: 14, padding: "13px 24px",
          background: dark ? "rgba(38,40,44,.92)" : "rgba(255,255,255,.92)", backdropFilter: "blur(12px)",
          borderBottom: `1px solid ${t.border}`, position: "fixed", top: 0, left: 256, right: 0, zIndex: 50
        }}>
          <button onClick={() => setSidebar(true)} aria-label="Open menu" aria-expanded={sidebar} className="lk-mobtog" style={{ border: "none", background: "transparent", color: t.text, cursor: "pointer", padding: 4 }}>
            <MenuIcon open={sidebar} />
          </button>
          <div className="lk-search" style={{
            display: "flex", alignItems: "center", gap: 9, background: t.hover,
            borderRadius: 11, padding: "9px 14px", flex: 1, maxWidth: 440,
            border: `1px solid transparent`, transition: "border-color .2s", visibility: mayGroup.score || tab === "home" ? undefined : "hidden"
          }}>
            <Search size={16} color={t.sub} />
            <input id="lk-search-input" value={tab === "home" ? homeSearch : search} onChange={(e) => (tab === "home" ? setHomeSearch : setSearch)(e.target.value)}
              aria-label={tab === "home" ? "Search pages and systems" : "Search employees or departments"} placeholder={tab === "home" ? "Search pages and systems" : "Search employees or departments…"} style={{
                border: "none", outline: "none",
                background: "transparent", color: t.text, fontSize: 13.5, width: "100%", boxShadow: "none"
              }} />
            {(tab === "home" ? homeSearch : search)
              ? <button onClick={() => (tab === "home" ? setHomeSearch : setSearch)("")} aria-label="Clear search" style={{ display: "grid", placeItems: "center", width: 36, height: 36, margin: "-9px -8px -9px 0", padding: 0, border: "none", background: "transparent", color: t.sub, cursor: "pointer" }}><X size={16} /></button>
              : <kbd style={{
                fontSize: 11, fontWeight: 600, color: t.sub, border: `1px solid ${t.border}`,
                borderRadius: 5, padding: "1px 6px", background: t.card
              }}>/</kbd>}
          </div>
          <div className="lk-header-actions" style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
            {/* NEW: last updated + manual refresh */}
            <span className="lk-updated" style={{
              display: "flex", alignItems: "center", gap: 5,
              fontSize: 12, color: t.sub, whiteSpace: "nowrap"
            }}>
              <Clock3 size={13} /> <span key={lastUpdated} className="lk-fade">{timeAgo(lastUpdated)}</span>
            </span>
            <button className="lk-spin-hover lk-hover" onClick={() => refreshData(true)} disabled={refreshing} title="Refresh data now"
              style={{
                border: `1px solid ${t.border}`, background: t.card, color: t.text, cursor: refreshing ? "wait" : "pointer",
                width: 36, height: 36, borderRadius: "50%", display: "grid", placeItems: "center"
              }}>
              <Spin busy={refreshing}><RefreshCw size={16} /></Spin>
            </button>
            {isAdmin && (
              <button className={tab === "home" ? "lk-hover hm-sync-btn" : "lk-hover"} onClick={startSync} aria-label="Sync Now" disabled={!!sync?.running}
                title={sync?.running ? (sync.message || "Syncing…") : `Load latest data from the Google Sheet · ${lastSyncText}`}
                style={{
                  display: "flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 22,
                  border: `1px solid ${sync?.running ? t.primary : t.border}`, background: sync?.running ? `${t.primary}14` : t.card,
                  color: sync?.running ? t.primary : t.text, fontSize: 13, fontWeight: 500, cursor: sync?.running ? "wait" : "pointer"
                }}>
                <Spin busy={!!sync?.running}><DatabaseZap size={15} /></Spin>
                <span className="lk-export-label">{sync?.running ? "Syncing…" : "Sync Now"}</span>
              </button>
            )}
            <Toast text={syncMsg} bad={/^(Sync failed|Only|Data was|Not saved)/.test(syncMsg)} />
            <div style={{ position: "relative", display: isBot || tab.startsWith("a-") || !(mayGroup.score || isFms) ? "none" : undefined /* nothing to export, or its lists have their own buttons */ }}>
              <button className="lk-hover" onClick={() => setReportOpen(!reportOpen)} style={{
                display: "flex", alignItems: "center", gap: 7,
                padding: "8px 14px", borderRadius: 22, border: `1px solid ${t.border}`,
                background: t.card, color: t.text, fontSize: 13, fontWeight: 500, cursor: "pointer"
              }}>
                <Download size={15} /> <span className="lk-export-label">Export Report</span>
                <ChevronDown size={14} style={{ transform: reportOpen ? "rotate(180deg)" : "none", transition: "transform var(--lk-base) var(--lk-move)" }} />
              </button>
              <Reveal open={reportOpen}>
                <>
                  <div onClick={() => setReportOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 59 }} />
                  <div className="lk-pop lk-report-pop" style={{
                    position: "absolute", right: 0, top: "calc(100% + 10px)", width: 270,
                    background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, zIndex: 61,
                    boxShadow: "0 10px 32px rgba(60,64,67,.22)", overflow: "hidden"
                  }}>
                    <div style={{
                      padding: "11px 16px", borderBottom: `1px solid ${t.border}`, fontWeight: 600,
                      fontSize: 13.5, color: t.text
                    }}>Export Center</div>
                    {REPORTS.map((rp, i) => (
                      <button key={i} onClick={() => { rp.fn(); setReportOpen(false); }} style={{
                        width: "100%",
                        display: "flex", alignItems: "center", gap: 12, padding: "11px 16px", border: "none",
                        background: "transparent", cursor: "pointer", textAlign: "left",
                        borderBottom: i < REPORTS.length - 1 ? `1px solid ${t.border}` : "none"
                      }}
                        onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                        <div style={{
                          width: 32, height: 32, borderRadius: 8, flexShrink: 0, display: "grid",
                          placeItems: "center", background: `${rp.color}1F`, color: rp.color
                        }}>
                          <rp.icon size={16} />
                        </div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: t.text }}>{rp.label}</div>
                          <div style={{ fontSize: 11, color: t.sub }}>{rp.desc}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              </Reveal>
            </div>
            <div style={{ position: "relative", display: mayGroup.score ? undefined : "none" }}>
              <button className={tab === "home" && toCheck ? "lk-bell hm-bell" : "lk-bell"} onClick={() => setNotifOpen(!notifOpen)} aria-label={toCheck ? `Notifications: ${toCheck} to check` : "Notifications"} aria-expanded={notifOpen} style={{
                position: "relative",
                border: "none", background: "transparent", color: t.text, cursor: "pointer", padding: 4
              }}>
                <Bell size={20} />
                {toCheck > 0 && <span style={{
                  position: "absolute", top: -3, right: -5, minWidth: 17, height: 17, padding: "0 4px", boxSizing: "border-box",
                  borderRadius: 9, background: t.danger, color: t.onPrimary, fontSize: 10.5, fontWeight: 700, lineHeight: "17px", textAlign: "center"
                }}>{toCheck}</span>}
              </button>
              <Reveal open={notifOpen}>
                <>
                  <div onClick={() => setNotifOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 59 }} />
                  <div className="lk-pop lk-notification-pop" style={{
                    position: "absolute", right: 0, top: "calc(100% + 10px)", width: 420, maxHeight: "min(640px, calc(100dvh - 90px))", overflowY: "auto", overscrollBehavior: "contain",
                    background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, zIndex: 60,
                    boxShadow: "0 8px 28px rgba(60,64,67,.22)"
                  }}>
                    <Notices t={t} list={notices} onPick={showPerson} />
                  </div>
                </>
              </Reveal>
            </div>
            <button className="lk-hover" onClick={(e) => switchTheme(e.currentTarget, () => setDark(!dark))} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} style={{
              border: "none", background: t.hover,
              color: t.text, cursor: "pointer", width: 36, height: 36, borderRadius: "50%",
              display: "grid", placeItems: "center"
            }}>
              <span key={dark ? "sun" : "moon"} className="lk-theme-icon">{dark ? <Sun size={17} /> : <Moon size={17} />}</span>
            </button>
            <div style={{ position: "relative" }}>
              <button onClick={() => setUserMenu(!userMenu)} aria-expanded={userMenu} aria-label="Account: logout" title="Account and logout" style={{
                display: "flex", alignItems: "center", gap: 8,
                border: "none", background: "transparent", cursor: "pointer", padding: 0
              }}>
                <div style={{
                  width: 34, height: 34, borderRadius: "50%", background: t.primary,
                  color: t.onPrimary, display: "grid", placeItems: "center", fontWeight: 600, fontSize: 13
                }}>
                  {(user.fullName || user.username || "?").charAt(0).toUpperCase()}
                </div>
              </button>
              <Reveal open={userMenu}>
                <>
                  <div onClick={() => setUserMenu(false)} style={{ position: "fixed", inset: 0, zIndex: 59 }} />
                  <div className="lk-pop lk-user-pop" style={{
                    position: "absolute", right: 0, top: "calc(100% + 10px)", width: 220,
                    background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, zIndex: 61,
                    boxShadow: "0 10px 32px rgba(60,64,67,.22)", overflow: "hidden"
                  }}>
                    <div style={{ padding: "14px 16px", borderBottom: `1px solid ${t.border}` }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{user.fullName}</div>
                      <div style={{ fontSize: 12, color: t.sub, marginTop: 2 }}>{user.email}</div>
                      <span style={{
                        display: "inline-block", marginTop: 7, padding: "2px 9px", borderRadius: 20,
                        fontSize: 11, fontWeight: 600, background: `${t.primary}1A`, color: t.primary
                      }}>
                        {user.role}{user.dept ? ` · ${user.dept}` : ""}
                      </span>
                    </div>
                    <button onClick={() => { setUserMenu(false); logOut(); }} style={{
                      width: "100%",
                      display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", border: "none",
                      background: "transparent", cursor: "pointer", color: t.danger, fontSize: 13.5, fontWeight: 500
                    }}
                      onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                      onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                      <LogOut size={16} /> Logout
                    </button>
                  </div>
                </>
              </Reveal>
            </div>
          </div>
        </header>

        {/* PAGE TITLE + FILTER BAR */}
        <div className="lk-titlebar" style={{
          display: tab === "home" ? "none" : "flex" /* Home has its own heading */, flexWrap: "wrap", gap: 14, padding: "16px 24px 4px",
          alignItems: "center", justifyContent: "space-between",
          position: "sticky", top: 0, zIndex: 30,
          background: dark ? "rgba(27,28,31,.92)" : "rgba(245,246,248,.92)", backdropFilter: "blur(8px)"
        }}>
          <div className="lk-title-copy" style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {!place.atHome && <button className="lk-hover lk-back" onClick={place.back} title="Back to the page before" style={{
              display: "inline-flex", alignItems: "center", gap: 5, flexShrink: 0, minHeight: 40, padding: "8px 14px 8px 10px", borderRadius: 22,
              border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer"
            }}><ChevronLeft size={17} /> Back</button>}
            <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-.6px", color: t.text }}>
              {isFms && "FMS · "}{isBot && "Bot · "}{(NAV.find((n) => n.id === tab) || { label: "No access" }).label}
            </h1>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: t.sub }}>
              Welcome back, {(user.fullName || user.username || "User").split(" ")[0]} · {tab.startsWith("a-") ? "people, roles and systems of this dashboard" : isBot ? "WhatsApp, chats and campaigns from BSM Automation" : tab === "doers" ? "who is Active and who is Inactive" : tab === "connectors" ? "what the dashboard is connected to" : tab === "erp" ? "daily production and lot inward from the ERP" : isFms ? "every number comes from the FMS sheets, 0 is the best score" : !mayGroup.score ? "the systems that are ON for you" : `${kpis.records ? fmt(kpis.records) : 0} records in view · work up to today`}
            </p>
            </div>
          </div>
          {/* the filters and the score cards say nothing about the systems */}
          {withScores && <div className={`lk-filters${filtersOpen ? " open" : ""}`} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <button className="lk-filter-toggle" tabIndex={window.matchMedia("(max-width:640px),(max-width:950px) and (max-height:500px)").matches ? 0 : -1} onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: t.sub, fontWeight: 500, fontFamily: "inherit" }}>
              <Filter size={15} /> Filters
              {(() => {
                const n = fDept.length + fStatus.length + (fScore ? 1 : 0) + (search ? 1 : 0) + (dateRange.start ? 1 : 0);
                return n ? <span key={n} className="lk-appear" style={{
                  marginLeft: 2, minWidth: 18, height: 18, borderRadius: 9, padding: "0 5px",
                  background: t.primary, color: t.onPrimary, fontSize: 11, fontWeight: 700,
                  display: "inline-flex", alignItems: "center", justifyContent: "center"
                }}>{n}</span> : null;
              })()}
              <ChevronDown className="lk-filter-arrow" size={16} />
            </button>
            <MultiSelect t={t} label="Department" options={deptOptions} selected={fDept} setSelected={setFDept} />
            <MultiSelect t={t} label="Status" options={["Active", "Inactive", "#N/A", "Blank"]} selected={fStatus} setSelected={setFStatus} />
            <select className="lk-hover" value={fScore} onChange={(e) => setFScore(e.target.value)} title="Filter employees by score"
              style={{
                padding: "9px 14px", borderRadius: 22, border: `1px solid ${t.border}`, background: t.card,
                color: t.text, fontSize: 13, fontWeight: 500, cursor: "pointer", outline: "none"
              }}>
              <option value="">All Scores</option>
              {SCORE_BANDS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
              <option value="custom">Custom range…</option>
            </select>
            {fScore === "custom" && (
              <span className="lk-appear" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {[["From", scoreMin, setScoreMin, "e.g. -20"], ["To", scoreMax, setScoreMax, "e.g. 0"]].map(([lbl, val, set, ph]) => (
                  <label key={lbl} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: t.sub }}>
                    {lbl}
                    <input type="number" step="any" value={val} placeholder={ph} onChange={(e) => set(e.target.value)}
                      aria-label={`Score ${lbl.toLowerCase()}`}
                      style={{
                        width: 78, padding: "8px 10px", borderRadius: 22, border: `1px solid ${t.border}`,
                        background: t.card, color: t.text, fontSize: 13, outline: "none"
                      }} />
                  </label>
                ))}
              </span>
            )}
            <DateRangePicker t={t} range={dateRange} setRange={setDateRange} min={dataDateRange.min} max={dataDateRange.max} />
            {/* NEW: density toggle */}
            <button className="lk-hover" onClick={() => setDensity(density === "comfortable" ? "compact" : "comfortable")}
              title="Toggle table density"
              style={{
                display: "flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: 22,
                border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontWeight: 500, cursor: "pointer"
              }}>
              <Rows3 size={15} /> {density === "comfortable" ? "Compact" : "Comfortable"}
            </button>
            {(fDept.length || fStatus.length || fScore || search || dateRange.start) ? (
              <button className="lk-hover lk-appear lk-clear" onClick={() => { setFDept([]); setFStatus([]); setFScore(""); setScoreMin(""); setScoreMax(""); setSearch(""); setDateRange({ start: null, end: null }); }} style={{
                display: "flex", alignItems: "center", gap: 5, padding: "9px 14px", borderRadius: 22,
                border: "none", background: `${t.danger}14`, color: t.danger, fontSize: 13,
                fontWeight: 600, cursor: "pointer"
              }}>
                <X size={14} /> Clear all
              </button>
            ) : null}
          </div>}
        </div>

        <main className={`lk-main lk-density-${density}`}
          id="lk-main-scroll"
          style={{
            padding: "18px 24px 28px", display: "flex", flexDirection: "column", gap: 20,
            position: "relative"
          }}>
          {withScores && <>
          {/* KPI GRID */}
          <CardDeck title="Overview" hint="Tap to see all 8 numbers">
            <KpiCard t={t} icon={Users} label="Total Employees" color="blue" value={fmt(kpis.total)} />
            <KpiCard t={t} icon={UserCheck} label="Active Employees" color="green" value={fmt(kpis.active)} />
            <KpiCard t={t} icon={UserX} label="Inactive Employees" color="red" value={fmt(kpis.inactive)} />
            <KpiCard t={t} icon={Activity} label="Total Activities" color="purple" value={fmt(kpis.planned)} />
            <KpiCard t={t} icon={CheckCircle2} label="Completed Activities" color="teal" value={fmt(kpis.actual)} />
            <KpiCard t={t} icon={Clock} label="Pending Activities" color="orange" value={fmt(kpis.pending)} />
            <KpiCard t={t} icon={Award} label="Average Score" value={kpis.avg}
              valueColor={scoreColor(parseFloat(kpis.avg))} ragLabel={ragBand(parseFloat(kpis.avg)).label} />
            <KpiCard t={t} icon={TrendingUp} label="Completion Rate" color="indigo" value={`${kpis.completion}%`} />
          </CardDeck>
          <CorrectionCard onOpen={openCorrection} />

          {/* AI INSIGHTS */}
          <Panel t={t} title={<span style={{ display: "flex", alignItems: "center", gap: 8 }}><Sparkles size={16} color={t.primary} /> AI Analytics</span>}>
            <div className="lk-ai-grid" style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))" }}>
              {insights.map((ins, i) => (
                <div key={i} style={{
                  display: "flex", gap: 10, padding: "12px 14px", borderRadius: 10,
                  background: ins.type === "good" ? `${t.success}14` : `${t.warning}1F`,
                  borderLeft: `3px solid ${ins.type === "good" ? t.success : t.warning}`
                }}>
                  <Sparkles size={16} color={ins.type === "good" ? t.success : t.warning} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span style={{ fontSize: 13, lineHeight: 1.45 }}>{ins.text}</span>
                </div>
              ))}
            </div>
          </Panel>
          </>}

          {/* TAB CONTENT */}
          <Page key={isBot ? "bot" : tab}>
          {!allowed && <Panel t={t}><div role="alert" style={{ padding: "30px 10px", textAlign: "center" }}>
            <strong style={{ fontSize: 17 }}>You cannot open this page</strong>
            <p style={{ margin: "8px 0 16px", color: t.sub, fontSize: 14 }}>It does not exist, or your Admin has not given you access to it.</p>
            <button className="lk-hover" onClick={() => place.go({ tab: "home" })} style={{ minHeight: 42, padding: "9px 18px", borderRadius: 10, border: "none", background: t.primary, color: t.onPrimary, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>Go to Home</button>
          </div></Panel>}
          {allowed && <>
          {tab === "home" && <Home key={user.username} user={user} see={see} dark={dark} hasScores={mayGroup.score} loading={!rows.length && (refreshing || (!lastUpdated && !dataError))} error={dataError && !rows.length && !refreshing} onRetry={() => refreshData(true)}
            kpis={kpis} people={empAgg} all={allEmployees} depts={fDept} setDepts={setFDept} options={deptOptions} moreFilters={!!(fStatus.length || fScore || search)} dated={!!dateRange.start}
            dates={<DateRangePicker t={t} range={dateRange} setRange={setDateRange} min={dataDateRange.min} max={dataDateRange.max} />}
            clearFilters={() => { setFStatus([]); setFScore(""); setScoreMin(""); setScoreMax(""); setSearch(""); }}
            syncText={`${lastSyncText}${lastUpdated ? ` · page updated ${timeAgo(lastUpdated)}` : ""}`} pages={homePages} q={homeSearch} setQ={setHomeSearch} links={homeLinks} onPerson={(row) => openCase(row, "tasks")} api={api} openSystem={(s) => place.go({ tab: "systems", work: s })} />}
          {tab === "systems" && (work
            ? <WorkPage t={t} api={api} system={work} onBack={place.back} onExpired={() => loginEnded()} />
            : <AllSystems key={JSON.stringify(systemsOn)} t={t} api={api} loggedIn onLogin={() => loginEnded()} type={place.type} onType={(type) => (type ? place.go({ tab, type }) : place.back())} onOpen={(s) => { place.go({ tab, type: place.type, work: s }); }} />)}
          {isBot && <Suspense fallback={<Bones label="Opening Marketing Automation Bot…" />}>
            <Automation token={user.token || ""} t={t} dark={dark} tab={tab} path={place.type} go={place.go} swap={place.swap} />
          </Suspense>}
          {isFms && <Suspense fallback={<Bones label="Opening the FMS page…" />}>
            <FmsPages tab={tab} t={t} api={api} isAdmin={isAdmin} exportRef={fmsExport} onLogin={() => loginEnded()} go={(id) => place.go({ tab: id })} onAsk={(text) => setFmsQuestion({ text })}
              ui={{ Panel, KpiCard, tone: { Good: RAG.green, Watch: RAG.amber, Poor: RAG.red } }} />
          </Suspense>}
          {tab === "dept" && (
            <>
              <Panel t={t} title="Department Performance Ranking" style={{ padding: 0 }} action={
                <button className="lk-hover" onClick={() => setAllSystemsOpen(!allSystemsOpen)} aria-expanded={allSystemsOpen}
                  title={allSystemsOpen ? "Hide all systems" : "Show the systems of all departments"}
                  style={{
                    display: "flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 20, cursor: "pointer",
                    border: `1px solid ${allSystemsOpen ? t.primary : t.border}`, background: allSystemsOpen ? `${t.primary}1A` : t.card,
                    color: t.primary, fontSize: 13, fontWeight: 600, fontFamily: "inherit"
                  }}>
                  <Layers size={16} /> All systems
                  <ChevronDown size={15} style={{ transform: allSystemsOpen ? "rotate(180deg)" : "none", transition: "transform var(--lk-base) var(--lk-move)" }} />
                </button>
              }>
                <Expand open={allSystemsOpen}>
                  <div style={{ marginBottom: 18, border: `1px solid ${t.border}`, borderRadius: 12, overflow: "hidden" }}>
                    <DepartmentSystems all api={api} t={t} scoreCell={(s) => ({ background: scoreBg(s), color: scoreColor(s) })} />
                  </div>
                </Expand>
                <div className="lk-scroll" style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead><tr>
                      <Th>Rank</Th><Th>Department</Th><Th align="right">Records</Th>
                      <Th align="right">Score</Th><Th align="right">Pending</Th>
                      <Th align="right">Completion %</Th><Th align="right">On-Time %</Th><Th align="right">Late %</Th>
                    </tr></thead>
                    <SlideRows order={deptAgg.map((d) => d.dept).join("|")}>
                      {deptAgg.map((d, i) => (
                        <Fragment key={d.dept}>
                        <tr style={{ borderTop: `1px solid ${t.border}`, cursor: "pointer" }}
                          tabIndex={0} aria-expanded={openDept === d.dept} title="Show rolled-out systems"
                          onClick={() => setOpenDept(openDept === d.dept ? null : d.dept)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenDept(openDept === d.dept ? null : d.dept); } }}>
                          <td style={{ padding: "11px 12px", fontWeight: 600, color: t.sub }}>{d.avg == null ? "–" : i + 1}</td>
                          <td className="name-cell" title={d.dept}><span aria-hidden="true" style={{ display: "inline-block", marginRight: 6, color: t.sub, fontSize: 11, transition: "transform var(--lk-base) var(--lk-move)", transform: openDept === d.dept ? "rotate(90deg)" : "none" }}>▶</span>{d.dept}</td>
                          <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(d.count)}</td>
                          <td style={{
                            padding: "11px 12px", textAlign: "right", fontWeight: 600,
                            background: scoreBg(d.avg), color: scoreColor(d.avg)
                          }}><Score value={d.avg} /></td>
                          <td style={{
                            padding: "11px 12px", textAlign: "right",
                            background: pendingBg(d.pending, Math.max(...deptAgg.map(x => x.pending), 1))
                          }}>{fmt(d.pending)}</td>
                          <td style={{ padding: "11px 12px", textAlign: "right" }}>{d.completion}%</td>
                          <td style={{ padding: "11px 12px", textAlign: "right", color: t.success }}>{d.onTimePct}%</td>
                          <td style={{ padding: "11px 12px", textAlign: "right", color: t.danger }}>{d.latePct}%</td>
                        </tr>
                        <Expand open={openDept === d.dept} wrap={(box) => <tr><td className="lk-unfold-cell" colSpan={8}>{box}</td></tr>}>
                          <DepartmentSystems dept={d.dept} api={api} t={t} scoreCell={(s) => ({ background: scoreBg(s), color: scoreColor(s) })} />
                        </Expand>
                        </Fragment>
                      ))}
                    </SlideRows>
                  </table>
                </div>
              </Panel>

              <div className="lk-chart-grid" style={{ display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))" }}>
                <Panel t={t} title="Department Comparison">
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={deptAgg} layout="vertical" margin={{ left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={t.border} horizontal={false} />
                      <XAxis type="number" stroke={t.sub} fontSize={11} />
                      <YAxis type="category" dataKey="dept" stroke={t.sub} fontSize={10.5} width={92} />
                      <Tooltip contentStyle={{ background: t.card, border: `1px solid ${t.border}`, borderRadius: 8, color: t.text }} />
                      <Bar dataKey="avg" radius={[0, 5, 5, 0]} name="Avg Score" {...chartMotion()}>
                        {deptAgg.map((d, i) => <Cell key={i} fill={scoreColor(d.avg)} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Panel>
                <Panel t={t} title="Completion Rate by Department">
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={deptAgg}>
                      <defs>
                        <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={t.primary} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={t.primary} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={t.border} />
                      <XAxis dataKey="dept" stroke={t.sub} fontSize={9.5} angle={-30} textAnchor="end" height={70} interval={0} />
                      <YAxis stroke={t.sub} fontSize={11} />
                      <Tooltip contentStyle={{ background: t.card, border: `1px solid ${t.border}`, borderRadius: 8, color: t.text }} />
                      <Area type="monotone" dataKey="completion" stroke={t.primary} strokeWidth={2} fill="url(#g1)" name="Completion %" {...chartMotion()} />
                    </AreaChart>
                  </ResponsiveContainer>
                </Panel>
              </div>
            </>
          )}

          {(tab === "deptTop" || tab === "deptLow") && (() => {
            const isTop = tab === "deptTop";
            const list = isTop ? deptTopList : deptLowList;
            const accent = isTop ? t.success : t.danger;
            const Ic = isTop ? TrendingUp : TrendingDown;
            const td = { padding: "11px 12px", textAlign: "right" };
            return (
              <Panel t={t} style={{ padding: 0 }} title={
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Ic size={16} color={accent} />
                  {isTop ? "Highest Scorer per Department" : "Lowest Scorer per Department"}
                  <span style={{ fontSize: 12, fontWeight: 400, color: t.sub }}>· {list.length} departments · use Export to save as Excel / PDF</span>
                </span>
              }>
                <div className="lk-scroll" style={{ overflowX: "auto" }}>
                  <table className="lk-named lk-persons" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead><tr>
                      <Th>Rank</Th><Th>Name</Th><Th>Department</Th>
                      <Th align="right">Score</Th><Th align="right">Planned</Th><Th align="right">Actual</Th>
                      <Th align="right">On-Time</Th><Th align="right">Late</Th><Th align="right">Pending</Th>
                    </tr></thead>
                    <SlideRows order={list.map((r) => r.dept).join("|")}>
                      {list.map((r, i) => (
                        <tr key={r.dept} style={{ borderTop: `1px solid ${t.border}` }}>
                          <td style={{ padding: "11px 12px", fontWeight: 600, color: t.sub }}>{i + 1}.</td>
                          <td style={{ padding: "11px 12px", fontWeight: 600, whiteSpace: "nowrap" }}><DoerName name={r.name} link={r.link} /><small className="lk-dept-sub">{r.dept}</small></td>
                          <td className="name-cell" title={r.dept} style={{ padding: "11px 12px", color: t.sub }}>{r.dept}</td>
                          <td style={{ ...td, fontWeight: 700, background: scoreBg(r.score), color: scoreColor(r.score) }}><Score key={r.name} count value={r.score} /></td>
                          <td style={td}>{fmt(r.planned)}</td>
                          <td style={td}>{fmt(r.actual)}</td>
                          <td style={{ ...td, color: t.success }}>{fmt(r.onTime)}</td>
                          <td style={{ ...td, color: t.danger }}>{fmt(r.late)}</td>
                          <td style={td}>{fmt(r.pending)}</td>
                        </tr>
                      ))}
                      {!list.length && (
                        <tr><td colSpan={9} style={{ padding: 24, textAlign: "center", color: t.sub }}>No data for the current filters.</td></tr>
                      )}
                    </SlideRows>
                  </table>
                </div>
              </Panel>
            );
          })()}

          {tab === "doers" && <Doers t={t} Panel={Panel} isAdmin={isAdmin} onLogin={() => loginEnded()} doers={doers} error={doersError} onRetry={loadDoers} busy={statusBusy} onSet={setEmployeeStatus} />}

          {tab === "emp" && (
            <Panel t={t} title={`Employee Performance · ${sorted.length} employees`} style={{ padding: 0 }}>
              <div ref={scrollRef} className="lk-scroll" style={{ overflowX: "auto" }} onScroll={onTableScroll}>
                <table className="lk-named lk-persons" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead><tr>
                    <Th>Rank</Th><Th k="name">Employee</Th><Th k="dept">Department</Th>
                    <Th k="score" align="right">Score</Th><Th k="planned" align="right">Planned</Th>
                    <Th k="actual" align="right">Actual</Th><Th k="onTime" align="right">On-Time</Th>
                    <Th k="late" align="right">Late</Th><Th k="pending" align="right">Pending</Th>
                    <Th k="active">Status</Th>
                  </tr></thead>
                  <SlideRows order={visibleRows.map((r) => r.id).join("|")}>
                    {visibleRows.length === 0 && (
                      <tr><td colSpan={10} style={{ padding: "40px 24px", textAlign: "center", color: t.sub }}>
                        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>No employees match your filters</div>
                        <div style={{ fontSize: 12.5 }}>Try clearing filters or widening the date range.</div>
                      </td></tr>
                    )}
                    {visibleRows.map((r, i) => (
                      <Fragment key={r.id}>
                      <tr className="lk-row" style={{ borderTop: `1px solid ${t.border}` }}
                        onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                        {/* rank: the report on this page; name: the doer's own Google Sheet */}
                        <td style={{ padding: 0 }}>
                          <button className="lk-hover" onClick={() => setOpenDoer(openDoer === r.name ? null : r.name)} aria-expanded={openDoer === r.name}
                            aria-label={`Rank ${r.score == null ? "none" : i + 1}: show the work of ${r.name}`} title="Show the work sheet by sheet"
                            style={{ width: "100%", minHeight: 40, padding: "10px 12px", border: "none", background: "transparent", color: t.primary, font: "inherit", fontWeight: 600, textAlign: "left", whiteSpace: "nowrap", cursor: "pointer" }}>
                            <span aria-hidden="true" style={{ display: "inline-block", marginRight: 6, color: t.sub, fontSize: 11, transition: "transform var(--lk-base) var(--lk-move)", transform: openDoer === r.name ? "rotate(90deg)" : "none" }}>▶</span>{r.score == null ? "–" : i + 1}
                          </button>
                        </td>
                        <td style={{ padding: "10px 12px", fontWeight: 600 }}><DoerName name={r.name} link={r.link} /><small className="lk-dept-sub">{r.dept}</small></td>
                        <td style={{ padding: "10px 12px", color: t.sub }}>{r.dept}</td>
                        <td style={{
                          padding: "10px 12px", textAlign: "right", fontWeight: 600,
                          background: scoreBg(r.score), color: scoreColor(r.score)
                        }}><Score value={r.score} /></td>
                        <td style={{ padding: "10px 12px", textAlign: "right" }}>{fmt(r.planned)}</td>
                        <td style={{ padding: "10px 12px", textAlign: "right" }}>{fmt(r.actual)}</td>
                        <td style={{ padding: "10px 12px", textAlign: "right" }}>{fmt(r.onTime)}</td>
                        <td style={{ padding: "10px 12px", textAlign: "right" }}>{fmt(r.late)}</td>
                        <td style={{ padding: "10px 12px", textAlign: "right", background: pendingBg(r.pending, maxPending) }}>{fmt(r.pending)}</td>
                        <td style={{ padding: "10px 12px" }}>
                          {(() => {
                            const pill = {
                              padding: "3px 9px", borderRadius: 20, fontSize: 11.5, fontWeight: 600,
                              background: r.active === "Active" ? `${t.success}22` : `${t.sub}22`,
                              color: r.active === "Active" ? t.success : t.sub
                            };
                            if (!isAdmin) return <span style={pill}>{r.active}</span>;
                            const next = r.active === "Active" ? "Inactive" : "Active";
                            return (
                              <button type="button" className="lk-hover" disabled={!!statusBusy} onClick={() => setEmployeeStatus(r.name, next)}
                                title={`Make ${next}`} aria-label={`${r.name} is ${r.active}. Make ${next}`}
                                style={{ minHeight: 40, margin: "-10px -6px", padding: "0 6px", border: "none", borderRadius: 8, background: "transparent", font: "inherit", whiteSpace: "nowrap", cursor: statusBusy ? "wait" : "pointer" }}>
                                <span style={{ ...pill, display: "inline-flex", alignItems: "center", gap: 3 }}>{statusBusy === r.name ? "Saving…" : r.active}<ChevronDown size={12} aria-hidden="true" /></span>
                              </button>
                            );
                          })()}
                        </td>
                      </tr>
                      <Expand open={openDoer === r.name} wrap={(box) => <tr><td className="lk-unfold-cell" colSpan={10}>{box}</td></tr>}>
                        <DoerReport row={r} from={doerDates.from} to={doerDates.to} api={api} t={t} scoreCell={(s) => ({ background: scoreBg(s), color: scoreColor(s) })} />
                      </Expand>
                      </Fragment>
                    ))}
                  </SlideRows>
                </table>
                {visibleCount < sorted.length && (
                  <div style={{ textAlign: "center", padding: "14px", fontSize: 12.5, color: t.sub }}>
                    Loading more… ({visibleCount} of {sorted.length})
                  </div>
                )}
              </div>
              <div style={{
                padding: "10px 18px", borderTop: `1px solid ${t.border}`,
                fontSize: 12.5, color: t.sub
              }}>
                Showing {Math.min(visibleCount, sorted.length)} of {sorted.length} employees
              </div>
            </Panel>
          )}

          {tab === "monthly" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <Panel t={t} style={{ padding: 0 }}
                title={<div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", width: "100%", justifyContent: "space-between" }}>
                  <span>Scoring View</span>
                  <select aria-label="Scoring view" value={scoringView} onChange={(e) => setScoringView(e.target.value)}
                    style={{
                      padding: "8px 14px", borderRadius: 10, border: `1px solid ${t.border}`,
                      background: t.card, color: t.text, fontSize: 13, fontWeight: 600, cursor: "pointer", outline: "none"
                    }}>
                    <option value="doer">Doer Name Wise Score</option>
                    <option value="dept">Department Wise Score</option>
                    <option value="week">Weekly Score</option>
                    <option value="month">Monthly Score</option>
                    <option value="year">Yearly Score</option>
                  </select>
                </div>}>
                <div className="lk-scroll" style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead><tr>
                      {["Rank", scoringView === "doer" ? "Doer Name" : scoringView === "dept" ? "Department" : scoringView === "week" ? "Week" : scoringView === "month" ? "Month & Year" : "Year",
                        "Score", "Planned", "Completed", "Pending", "Completion %"].map((h, i) => (
                          <th key={h} style={{
                            padding: "11px 12px", textAlign: i >= 2 ? "right" : "left",
                            fontSize: 12, fontWeight: 600, color: t.header, position: "sticky", top: 0,
                            background: t.hover, whiteSpace: "nowrap"
                          }}>{h}</th>
                        ))}
                    </tr></thead>
                    <SlideRows order={scoringData.map((g) => g.label).join("|")}>
                      {scoringData.length === 0 && (
                        <tr><td colSpan={7} style={{ padding: 24, textAlign: "center", color: t.sub }}>No data for this view.</td></tr>
                      )}
                      {scoringData.map((g, i) => (
                        <tr key={g.label} className="lk-row" style={{ borderTop: `1px solid ${t.border}` }}
                          onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                          onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                          <td className="rank-cell">{g.score == null ? "–" : i + 1}</td>
                          <td className="name-cell" title={g.label}>{g.label}</td>
                          <td style={{
                            padding: "11px 12px", textAlign: "right", fontWeight: 600,
                            background: scoreBg(g.score), color: scoreColor(g.score)
                          }}><Score value={g.score} /></td>
                          <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(g.planned)}</td>
                          <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(g.actual)}</td>
                          <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(g.pending)}</td>
                          <td style={{ padding: "11px 12px", textAlign: "right" }}>{g.completion}%</td>
                        </tr>
                      ))}
                    </SlideRows>
                  </table>
                </div>
                <div style={{ padding: "10px 18px", borderTop: `1px solid ${t.border}`, fontSize: 12.5, color: t.sub }}>
                  {scoringData.length} groups · grouped by {scoringView === "doer" ? "doer name" : scoringView === "dept" ? "department" : scoringView === "week" ? "week" : scoringView === "month" ? "month & year" : "year"}
                </div>
              </Panel>

              <Panel t={t} title={`Monthly Breakdown · ${MONTHLY.length} months`} style={{ padding: 0 }}>
                <div className="lk-scroll" style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead><tr>
                      <Th>Month</Th><Th align="right">Score</Th>
                      <Th align="right">Activities Done</Th><Th align="right">Completion %</Th>
                      <Th align="right">Trend</Th>
                    </tr></thead>
                    <SlideRows order={MONTHLY.map((m) => m.key).join("|")}>
                      {MONTHLY.map((m, i) => {
                        const prev = i > 0 ? MONTHLY[i - 1].score : m.score;
                        const up = m.score >= prev, known = m.score != null && prev != null;
                        return (
                          <tr key={m.month} className="lk-row" style={{ borderTop: `1px solid ${t.border}` }}
                            onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                            onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                            <td className="name-cell" title={m.month}>{m.month}</td>
                            <td style={{
                              padding: "11px 12px", textAlign: "right", fontWeight: 600,
                              background: scoreBg(m.score), color: scoreColor(m.score)
                            }}><Score value={m.score} /></td>
                            <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(m.activities)}</td>
                            <td style={{ padding: "11px 12px", textAlign: "right" }}>{m.completion}%</td>
                            <td style={{ padding: "11px 12px", textAlign: "right" }}>
                              <span style={{
                                display: "inline-flex", alignItems: "center", gap: 4,
                                color: up ? t.success : t.danger, fontWeight: 600, fontSize: 12
                              }}>
                                {!known ? "–" : <>{up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                                {Math.abs(+(m.score - prev).toFixed(1))}</>}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </SlideRows>
                  </table>
                </div>
                <div style={{
                  padding: "10px 18px", borderTop: `1px solid ${t.border}`,
                  fontSize: 12.5, color: t.sub
                }}>
                  {MONTHLY.length} months
                </div>
              </Panel>
            </div>
          )}

          {tab === "yearly" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <Panel t={t} title={`Year-over-Year Summary · ${YEARLY.length} years`} style={{ padding: 0 }}>

                <div className="lk-score-table-wrap">
                  <table className="lk-score-table">
                    <thead><tr>
                      <Th>Year</Th><Th align="right">Score</Th>
                      <Th align="right">Productivity %</Th><Th align="right">Activities Done</Th>
                      <Th align="right">YoY Growth</Th>
                    </tr></thead>
                    <SlideRows order={YEARLY.map((y) => y.year).join("|")}>
                      {YEARLY.map((y, i) => {
                        const prev = i > 0 ? YEARLY[i - 1].activities : y.activities;
                        const growth = prev ? +(((y.activities - prev) / prev) * 100).toFixed(1) : 0;
                        const up = growth >= 0;
                        return (
                          <tr key={y.year} className="lk-row" style={{
                            borderTop: `1px solid ${t.border}`,
                            cursor: "pointer", background: String(y.year) === String(activeYear) ? `${t.primary}0D` : "transparent"
                          }}
                            onClick={() => setSelYear(y.year)}
                            onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                            onMouseLeave={(e) => e.currentTarget.style.background = String(y.year) === String(activeYear) ? `${t.primary}0D` : "transparent"}>
                            <td className="name-cell" title={y.year}><button type="button" aria-pressed={String(y.year) === String(activeYear)} style={{ padding: 0, border: "none", background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>{y.year}</button></td>
                            <td style={{
                              padding: "11px 12px", textAlign: "right", fontWeight: 600,
                              background: scoreBg(y.score), color: scoreColor(y.score)
                            }}><Score value={y.score} /></td>
                            <td style={{ padding: "11px 12px", textAlign: "right" }}>{y.productivity}%</td>
                            <td style={{ padding: "11px 12px", textAlign: "right" }}>{fmt(y.activities)}</td>
                            <td style={{ padding: "11px 12px", textAlign: "right" }}>
                              <span style={{
                                display: "inline-flex", alignItems: "center", gap: 4,
                                color: up ? t.success : t.danger, fontWeight: 600, fontSize: 12
                              }}>
                                {i === 0 ? "—" : <>{up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}{Math.abs(growth)}%</>}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </SlideRows>
                  </table>
                </div>
                <div style={{
                  padding: "10px 18px", borderTop: `1px solid ${t.border}`,
                  fontSize: 12.5, color: t.sub
                }}>
                  {YEARLY.length} years · click a year to see its employees below
                </div>
              </Panel>

              <Panel t={t} style={{ padding: 0 }}
                title={<div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <span>Employee Performance · {activeYear || "—"}</span>
                  <span style={{ fontSize: 12, color: t.sub, fontWeight: 400 }}>({yearEmployees.length} employees)</span>
                </div>}
                action={periodPicker(YEARLY, activeYear, setSelYear, (y) => y.year, (y) => y.year)}>
                {empDetailTable(yearEmployees)}
              </Panel>
            </div>
          )}

          {tab === "form" && <Frame key="form" src={FORM_URL} title="Employee Form" t={t} />}

          {tab === "survey" && <Frame key="survey" src={SURVEY_URL} title="Customer Survey" t={t} />}


          {tab === "scores" && (
            <Panel t={t} title={`Score Summary · ${scoreSummary.length} employees`} style={{ padding: 0 }}>
              <div className="lk-scroll" style={{ overflowX: "auto" }}>
                <table className="lk-named lk-persons" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead><tr>
                    {[
                      { label: "Rank", key: null, align: "left" },
                      { label: "Name", key: "name", align: "left" },
                      { label: "Department", key: "dept", align: "left" },
                      { label: "Weekly Score", key: "weekly", align: "right" },
                      { label: "Monthly Score", key: "monthly", align: "right" },
                      { label: "Yearly Score", key: "yearly", align: "right" },
                    ].map((col) => (
                      <th key={col.label}
                        aria-sort={ariaSort(col.key && scoreSort.key === col.key, scoreSort.dir)}
                        style={{
                          padding: "11px 12px", textAlign: col.align,
                          fontSize: 12, fontWeight: 800, color: t.header, position: "sticky", top: 0,
                          background: t.hover, whiteSpace: "nowrap", userSelect: "none"
                        }}>
                        <SortHead on={scoreSort.key === col.key} dir={scoreSort.dir} align={col.align}
                          onSort={col.key && (() => setScoreSort((s) => ({ key: col.key, dir: s.key === col.key && s.dir === "desc" ? "asc" : "desc" })))}>
                          <span>{col.label.replace(" Score", "")}{col.label.endsWith(" Score") && <span className="lk-long"> Score</span>}</span>
                        </SortHead>
                      </th>
                    ))}
                  </tr></thead>
                  <SlideRows order={scoreSummarySorted.map((r) => r.name).join("|")}>
                    {scoreSummarySorted.length === 0 && (
                      <tr><td colSpan={6} style={{ padding: 24, textAlign: "center", color: t.sub }}>No data.</td></tr>
                    )}
                    {scoreSummarySorted.map((r, i) => (
                      <tr key={r.name} className="lk-row" style={{ borderTop: `1px solid ${t.border}` }}
                        onMouseEnter={(e) => e.currentTarget.style.background = t.hover}
                        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                        <td className="rank-cell">{r.yearly == null && r.monthly == null && r.weekly == null ? "–" : i + 1}</td>
                        <td className="name-cell" title={r.name}><DoerName name={r.name} /><small className="lk-dept-sub">{r.dept}</small></td>
                        <td style={{ padding: "11px 12px", color: t.sub }}>{r.dept}</td>
                        <td style={{
                          padding: "11px 12px", textAlign: "right", fontWeight: 600,
                          background: r.weekly != null ? scoreBg(r.weekly) : "transparent",
                          color: r.weekly != null ? scoreColor(r.weekly) : t.sub
                        }}><Score value={r.weekly} /></td>
                        <td style={{
                          padding: "11px 12px", textAlign: "right", fontWeight: 600,
                          background: r.monthly != null ? scoreBg(r.monthly) : "transparent",
                          color: r.monthly != null ? scoreColor(r.monthly) : t.sub
                        }}><Score value={r.monthly} /></td>
                        <td style={{
                          padding: "11px 12px", textAlign: "right", fontWeight: 600,
                          background: r.yearly != null ? scoreBg(r.yearly) : "transparent",
                          color: r.yearly != null ? scoreColor(r.yearly) : t.sub
                        }}><Score value={r.yearly} /></td>
                      </tr>
                    ))}
                  </SlideRows>
                </table>
              </div>
              <div style={{ padding: "10px 18px", borderTop: `1px solid ${t.border}`, fontSize: 12.5, color: t.sub }}>
                Weekly = latest week · Monthly = latest month · Yearly = latest year (per employee)
              </div>
            </Panel>
          )}

          {tab === "board" && (
            <div className="lk-chart-grid" style={{ display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))" }}>
              <Panel t={t} title={<span style={{ display: "flex", alignItems: "center", gap: 8 }}><Trophy size={16} color={t.success} /> Top 10 Performers</span>} style={{ padding: 0 }}>
                <SlideRows as="div" order={top10.map((r) => r.id).join("|")}>
                {top10.map((r, i) => (
                  <div key={r.id} style={{
                    display: "flex", alignItems: "center", gap: 12, padding: "11px 18px",
                    borderTop: i ? `1px solid ${t.border}` : "none"
                  }}>
                    <span style={{ position: "relative",
                      width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center",
                      fontSize: 12, fontWeight: 700, color: i < 3 ? "#202124" : t.onPrimary,
                      background: i === 0 ? "#FBBC04" : i === 1 ? "#9AA0A6" : i === 2 ? "#CD7F32" : t.primary
                    }}>{i + 1}{i === 0 && <Confetti go={newLeader === r.id} onDone={leaderSeen} colors={[t.primary, t.success, t.warning, t.danger]} />}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{caseName(r)}</div>
                      <div style={{ fontSize: 11.5, color: t.sub }}>{r.dept}</div>
                    </div>
                    {caseWhy(r)}
                    <span style={{
                      minWidth: 68, boxSizing: "border-box", textAlign: "center", padding: "3px 10px", borderRadius: 20, fontWeight: 700, fontSize: 13,
                      background: scoreBg(r.score), color: scoreColor(r.score)
                    }}><Score value={r.score} /></span>
                  </div>
                ))}
                </SlideRows>
              </Panel>
              <Panel t={t} title={<span style={{ display: "flex", alignItems: "center", gap: 8 }}><TrendingDown size={16} color={t.danger} /> Bottom 10 Performers</span>} style={{ padding: 0 }}>
                <SlideRows as="div" order={bottom10.map((r) => r.id).join("|")}>
                {bottom10.map((r, i) => (
                  <div key={r.id} style={{
                    display: "flex", alignItems: "center", gap: 12, padding: "11px 18px",
                    borderTop: i ? `1px solid ${t.border}` : "none"
                  }}>
                    <span style={{
                      width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center",
                      fontSize: 12, fontWeight: 700, color: t.onPrimary, background: t.danger
                    }}>{i + 1}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{caseName(r)}</div>
                      <div style={{ fontSize: 11.5, color: t.sub }}>{r.dept}</div>
                    </div>
                    {caseWhy(r)}
                    <span style={{
                      minWidth: 68, boxSizing: "border-box", textAlign: "center", padding: "3px 10px", borderRadius: 20, fontWeight: 700, fontSize: 13,
                      background: scoreBg(r.score), color: scoreColor(r.score)
                    }}><Score value={r.score} /></span>
                  </div>
                ))}
                </SlideRows>
              </Panel>
            </div>
          )}
          <DoerCase open={tab === "board" || tab === "home" ? doerCase : null} setOpen={setDoerCase} api={api} t={t} tone={(v) => ({ background: scoreBg(v), color: scoreColor(v) })} />
          {tab === "emails" && isAdmin && <EmployeeEmails t={t} employees={allEmployees} api={api} />}
          {tab === "connectors" && isAdmin && <Connectors t={t} Panel={Panel} api={api} onSync={startSync} syncing={!!sync?.running} syncedAt={sync?.running ? "" : sync?.last?.finishedAt} formUrl={FORM_URL} surveyUrl={SURVEY_URL} onFms={() => place.go({ tab: FMS_PAGES[0][0] })} onErp={() => place.go({ tab: "erp" })} />}
          {tab === "erp" && isAdmin && <Erp t={t} Panel={Panel} KpiCard={KpiCard} api={api} exportRef={erpExport} />}
          {tab.startsWith("a-") && isAdmin && <Suspense fallback={<Bones label="Opening the Admin Panel…" />}>
            <AdminPanel tab={tab} path={place.type} t={t} dark={dark} api={api} me={user} depts={deptOptions} employees={allEmployees}
              go={(id, type = "", quiet) => (quiet ? place.swap : place.go)({ tab: id, type })} say={(text, bad) => sayAboutSync(bad ? `Not saved: ${text}` : text)} />
          </Suspense>}
          </>}
          </Page>
          {user.token && <CorrectionPage key={user.token} t={t} apiUrl={API_URL} token={user.token} open={correction} onClose={() => setCorrection(false)} onExpired={() => loginEnded()} />}
          {/* AI assistant: sits above the back-to-top button */}
          {see.scope === "all" && <ChatPanel t={t} apiUrl={API_URL} page={tab} name={user.fullName} user={user.username} raised={showTop} question={fmsQuestion}
            filters={{
              dept: fDept, status: fStatus, score: fScore, scoreMin, scoreMax, search,
              start: dateRange.start ? fmtDate(dateRange.start) : "", end: dateRange.end ? fmtDate(dateRange.end) : ""
            }} />}
          {/* NEW: back-to-top button */}
          <Reveal open={showTop}>
            <button className="lk-back-top" onClick={() => window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" })}
              title="Back to top"
              style={{
                position: "fixed", bottom: 24, right: 24,
                width: 44, height: 44, borderRadius: "50%", border: "none", cursor: "pointer",
                background: t.primary, color: t.onPrimary, boxShadow: "0 6px 20px rgba(26,115,232,.4)",
                display: "grid", placeItems: "center", zIndex: 40
              }}>
              <ArrowUp size={20} />
            </button>
          </Reveal>
        </main>
      </div>
    </div>
    </TableSort.Provider></DataStamp.Provider>
  );
}