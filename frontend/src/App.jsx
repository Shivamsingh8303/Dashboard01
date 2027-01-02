import { useState, useMemo, useEffect, useRef } from "react";
import { Card, NumberCard, PageHeader } from "./ui/kit";
import { BoardPage, DepartmentPage, EmployeePage, MonthlyPage, ScorerPage, SummaryPage, YearlyPage } from "./score/ScorePages";
import { Totals } from "./score/parts";
import { lateShare, quickTest, setScoreRange } from "./score/scoreMath";
import { PAGE_COLOURS, applyTheme, saveTheme, savedDark, themeOf } from "./ui/tokens";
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
  Lock, Eye, EyeOff, LogOut, FileText, FileSpreadsheet, FileJson,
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

const DEPARTMENTS = [
  "MDO", "PRODUCTION", "MAINTENANCE", "MARKET & SALES", "QC", "ADMIN", "MIS",
  "HR", "QA", "ENERGY SAVING", "ACCOUNT", "EXCISE", "CONSULTANT",
];

const DAY = 86400000;

/* ----------------------------------------------------------------
   HELPERS
----------------------------------------------------------------- */
const fmt = (n) => n.toLocaleString("en-US");

const FMS_ICONS = [LayoutDashboard, Layers, ListTree, UserSearch, Gauge, TriangleAlert, BellRing, Contact, NotebookText, MessageCircleQuestion, ShieldCheck];

/* ----------------------------------------------------------------
   SMALL UI PRIMITIVES
----------------------------------------------------------------- */
// The colour of each page's icon in the menu. A page inside a group has the colour of the group.
const colourOf = (n) => PAGE_COLOURS[n.group || n.id];
const BOT_LOOK = { // Marketing Automation Bot: the icon of each part
  "bot-home": LayoutDashboard, "bot-marketing": Megaphone, "bot-channels": RadioTower, "bot-crm": Contact,
  "bot-chatbots": Bot, "bot-flows": Workflow, "bot-workspace": Settings,
};

// A card with a heading, for the pages that bring their own content.
const Panel = ({ title, action, children }) => <Card title={title} side={action}>{children}</Card>;
const KpiCard = ({ label, value, color, note }) => <NumberCard label={label} value={value} tone={{ red: "bad", orange: "bad", green: "good", teal: "good" }[color] || (color ? "accent" : "")} note={note} />;
const TONES = { Good: "good", Watch: "warn", Poor: "poor" }; for (const k in TONES) TONES[k] = { fg: `var(--ui-chip-${TONES[k]}-text)`, bg: `var(--ui-chip-${TONES[k]})`, ink: `var(--ui-${{ poor: "bad" }[TONES[k]] || TONES[k]})` }; // ink: as text on a card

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
function LoginLabel({ t, id, children }) {
  return <label htmlFor={id} style={{ fontSize: 12.5, fontWeight: 600, color: t.sub }}>{children}</label>;
}

function LoginPage({ onLogin, onChoose, note }) {
  const t = themeOf(false);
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
          border: "none", borderRadius: 10, background: t.button, color: t.onButton, fontSize: 14.5,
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
  const [dark, setDark] = useState(savedDark);
  const turnTheme = (e) => switchTheme(e.currentTarget, () => { setDark(!dark); applyTheme(!dark); saveTheme(!dark); });
  const t = themeOf(dark);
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

  // 👇 NEW: unique employee list (name + dept + status) for Home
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

  useEffect(() => { // back-to-top
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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
  const [groupsOpen, setGroupsOpen] = useState({ score: true, fms: tab.startsWith("fms-"), bot: tab.startsWith("bot-"), users: tab.startsWith("a-") }); // side menu: which groups are unfolded
  const [fmsQuestion, setFmsQuestion] = useState(null); // asked on the Ask FMS page, answered in the chat
  const [filtersOpen, setFiltersOpen] = useState(false); // phones only: the filters wait behind one button
  const [fStatus, setFStatus] = useState([]);
  const [fScore, setFScore] = useState(""); // "" = All Scores, otherwise a SCORE_BANDS id, or "custom"
  const [scoreMin, setScoreMin] = useState(""); // custom range: typed by the user, "" = no limit
  const [scoreMax, setScoreMax] = useState("");
  const [dateRange, setDateRange] = useState({ start: null, end: null });
  const [search, setSearch] = useState("");
  const [homeSearch, setHomeSearch] = useState(""); // Home: finds pages and systems, not people
  const [slideIn] = useState(tab === "home"); // the menu slides in once, when the dashboard starts on Home
  const [sort, setSort] = useState({ key: "score", dir: "desc" }), [quick, setQuick] = useState("all"); // Employee Performance: order and quick filter
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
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
    setScoreRange(list.map((e) => e.score));
    return list.map((e) => ({ ...e, lateShare: lateShare(e) }));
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
  const [doerCase, setDoerCase] = useState(null); // Leaderboard: the doer whose score or pending tasks are open
  const openCase = (row, tab) => setDoerCase({ row, tab, ...datesOfDoer(row.name) });
  const sorted = useMemo(() => {
    const arr = empAgg.filter(quickTest[quick]).sort((a, b) => {
      const av = a[sort.key], bv = b[sort.key];
      if (sort.key === "score" || sort.key === "lateShare") return byScore(av, bv, sort.dir) || a.name.localeCompare(b.name);
      if (typeof av === "string") return sort.dir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      return sort.dir === "asc" ? av - bv : bv - av;
    });
    return arr;
  }, [empAgg, sort, quick]);

  const MONTHLY = useMemo(() => monthlyFrom(filtered), [filtered]);
  const YEARLY = useMemo(() => yearlyFrom(filtered), [filtered]);

  // The chosen year, or the latest one.
  const activeYear = selYear || (YEARLY.length ? YEARLY[YEARLY.length - 1].year : null);

  // Resolve a row's year from its real "Year" field first.
  const rowYear = (r) => {
    let y = parseInt(String(r.year || "").trim(), 10);
    if (y >= 2000 && y <= 2100) return String(y);
    const my = String(r.monthYear || "").match(/\/(\d{4})$/);
    if (my) return my[1];
    if (r.date instanceof Date && !isNaN(r.date)) return String(r.date.getFullYear());
    return null;
  };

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
    ...FMS_PAGES.map(([id, label], i) => ({ id, label, icon: FMS_ICONS[i], group: "fms" })),
    { id: "systems", label: "All Systems", icon: Layers },
    { id: "form", label: "Employee Form", icon: FileText, form: true, href: "https://script.google.com/a/macros/bhaskarsilkmills.in/s/AKfycbxnMo8AIgEizuCRtoH4bQdza-nFcepsfgn7ayu-u7tdC1ozbwyr6O7oZW9iNz5ZQBxk/exec" },
    { id: "survey", label: "Customer Survey", icon: FileSpreadsheet, form: true },
    { id: "correction", label: "Correction", icon: Wrench, form: true },
    ...BOT_PARTS.map(({ id, label }) => ({ id, label, icon: BOT_LOOK[id], group: "bot" })),
    ...(isAdmin ? [
      { id: "a-home", label: "Overview", icon: LayoutDashboard, group: "users" },
      { id: "a-users", label: "Users", icon: Users, group: "users" },
      { id: "a-roles", label: "Roles & Permissions", icon: ShieldCheck, group: "users" },
      { id: "a-systems", label: "Systems Master", icon: Layers, group: "users" },
      { id: "a-activity", label: "Activity Log", icon: History, group: "users" },
      { id: "erp", label: "ERP Production", icon: Factory, admin: true },
      { id: "connectors", label: "Connectors", icon: Plug, admin: true },
    ] : []),
  ];
  // Only the pages this person may open. The server refuses the rest too.
  const NAV = ALL_PAGES.filter((n) => mayGroup[n.group] ?? true), page = NAV.find((n) => n.id === tab), allowed = !!page;

  // ---- Home ----
  const toPage = (id, before) => ({ href: addressOf({ tab: id, type: "", work: null }), open: () => { before?.(); place.go({ tab: id }); window.scrollTo(0, 0); } });
  const homeLinks = {
    score: toPage("emp", () => setSort({ key: "score", dir: "desc" })), pending: toPage("emp", () => setSort({ key: "pending", dir: "desc" })), done: toPage("dept"), people: toPage(isAdmin ? "doers" : "emp"),
  };
  const homePages = tab !== "home" ? [] : [
    ["emp", "Score", "Department and employee scores", "Performance", "score", Gauge, "employee performance leaderboard monthly yearly department summary"], [FMS_PAGES[0][0], "FMS", "Track each work flow", "Performance", "fms", Workflow, "flow stages late jobs"],
    ["systems", "All Systems", "Every system in one list", "Work", "systems", Layers, "checklist pms"], ["form", "Employee Form", "Rate skills and add feedback", "Work", "form", FileText], ["survey", "Customer Survey", "Record customer feedback", "Work", "survey", FileSpreadsheet],
    ["correction", "Correction", "Add or see system requests", "Work", "correction", Wrench], [BOT_PARTS[0].id, "Marketing Automation Bot", "Open the marketing bot", "Work", "bot", Bot, "whatsapp crm campaigns"],
    ["erp", "ERP Production", "Production data from ERP", "Admin", "erp", Factory], ["a-users", "User Management", "Add users and set access", "Admin", "slate", UserPlus, "admin panel roles permissions"], ["connectors", "Connectors", "Manage connected apps", "Admin", "connectors", Plug],
  ].filter(([id]) => NAV.some((n) => n.id === id)).map(([id, label, text, group, hue, icon, words]) => ({ id, label, text, group, icon, words, wide: id === "emp", colour: PAGE_COLOURS[hue === "slate" ? "users" : hue], ...(id === "correction" ? { open: openCorrection } : toPage(id)) }));

  if (mustChoose) return <ChangePassword t={themeOf(false)} name={mustChoose.fullName || mustChoose.username} onCancel={() => setMustChoose(null)} onSave={async (current, next) => {
    const r = await api("changePassword", { current, next }, mustChoose.token);
    return r.ok ? logIn(mustChoose, mustChoose.remember) : r;
  }} />;
  if (!user) return <LoginPage key={note} note={note} onLogin={logIn} onChoose={setMustChoose} />;

  if (loading && tab !== "home") return <LoadingPage t={t} />;

  return (
    <DataStamp.Provider value={rows}>
    <div className={mini ? "lk-mini" : undefined} style={{
      minHeight: "100vh", width: "100%", maxWidth: "100vw", overflowX: "clip",
      background: t.bg,
      color: t.text,
      fontFamily: "'Inter','Google Sans','Segoe UI',Roboto,system-ui,sans-serif",
      transition: "background .35s cubic-bezier(.4,0,.2,1)", WebkitFontSmoothing: "antialiased"
    }}>
      <style>{`
        
        *{box-sizing:border-box}
        html,body,#root{margin:0;padding:0;width:100%;max-width:100%;overflow-x:clip}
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
        .lk-scroll thead th,.lk-score-table thead th{background:var(--ui-hero)!important;color:var(--ui-on-hero)!important;font-weight:700!important;border-bottom:none!important}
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
        .lk-filters>button,.lk-filters>select,.lk-multiselect>button,.lk-date-button{min-height:44px;font-size:14px!important}
        /* table density */
        .lk-density-compact table td, .lk-density-compact table th{padding-top:5px!important;padding-bottom:5px!important;font-size:12px!important}
        .lk-density-compact .lk-row td{padding-top:5px!important;padding-bottom:5px!important}

        .lk-side-toggle{display:grid;place-items:center;width:44px;height:44px;flex:none;padding:0;border:none;border-radius:50%;background:transparent;color:${t.sub};cursor:pointer}
        .lk-side-toggle{position:relative;z-index:1;align-self:flex-end;margin:-14px -8px 0 0}
        .lk-side-toggle:hover{background:${t.hover};color:${t.text}}
        @media(max-width:860px){.lk-side-toggle{display:none}}
        @media(min-width:861px){
          .lk-mini .lk-sidebar{width:72px!important;padding:16px 10px!important}
          .lk-mini .lk-maincol{margin-left:72px!important}
          .lk-mini .lk-header{left:72px!important}
          .lk-mini .ui-logo,.lk-mini .lk-side-note,.lk-mini .lk-nav-arrow,.lk-mini .lk-nav-item>span:not(.lk-nav-tile){display:none!important}
          .lk-mini .lk-nav-item,.lk-mini .lk-nav-item:hover{justify-content:center;gap:0!important;padding:7px 0!important;font-size:0!important}
          .lk-mini .lk-nav-title{height:1px;padding:0;margin:8px 4px;overflow:hidden;font-size:0}
          .lk-mini .lk-side-toggle{align-self:center;margin:0}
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
  font-size: 12px;
  font-weight: 700;
  text-align: left;
  white-space: nowrap;
}

.lk-score-table thead th.num-head {
  text-align: right;
}

.lk-score-table tbody td {
  padding: 11px 12px;
  border-top: 1px solid var(--ui-line);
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
        padding: "20px 14px", display: "flex", flexDirection: "column", gap: 2,
        position: "fixed", left: 0, top: 0, height: "100vh",
        overflowY: "auto", overflowX: "hidden", zIndex: 45,
        WebkitOverflowScrolling: "touch"
      }}>
        <button className="lk-drawer-close" onClick={() => setSidebar(false)} aria-label="Close menu"><MenuIcon open={sidebar} /></button>
        <button type="button" className="lk-side-toggle" onClick={() => turnMini(!mini)} aria-label={mini ? "Show the whole menu" : "Show only icons"} title={mini ? "Show the whole menu" : "Show only icons"}>{mini ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
        <div className="ui-logo"><img src="/logo.webp" alt="Bhaskar Silk Mills" /></div>
        {(() => {
          const tile = (Icon, n, size) => <span className="lk-nav-tile" aria-hidden="true" style={{ width: size, height: size, borderRadius: size > 26 ? 9 : 7, background: colourOf(n), color: t.onButton }}><Icon size={Math.round(size * .58)} strokeWidth={2.1} /></span>;
          const title = (x) => <div className="lk-nav-title" >{x}</div>;
          const item = (n, i) => {
            const on = tab === n.id;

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
                  padding: n.sub ? "6px 8px 6px 44px" : n.group ? "6px 8px 6px 20px" : "7px 10px", minHeight: 44,
                  border: "none",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontSize: n.sub ? 12.5 : n.group ? 13 : 14,
                  fontWeight: on ? 600 : 500,
                  textAlign: "left",
                  background: on ? t.selected : "transparent",
                  color: t.text
                }}
                onMouseEnter={(e) => {
                  if (!on) e.currentTarget.style.background = t.hover;
                }}
                onMouseLeave={(e) => {
                  if (!on) e.currentTarget.style.background = "transparent";
                }}
              >
                {on && <NavMark place={navPlace} color={t.primary} />}

                {n.sub && (
                  <span style={{
                    position: "absolute", left: 32, top: -4, bottom: "50%", width: 9,
                    borderLeft: `1.5px solid ${t.border}`, borderBottom: `1.5px solid ${t.border}`,
                    borderBottomLeftRadius: 6
                  }} />
                )}
                {tile(n.icon, n, n.sub ? 24 : n.group ? 26 : 30)}
                {n.label}
              </button>
            );
          };
          const group = (id, label, Icon) => {
            const open = groupsOpen[id], inside = NAV.some((n) => n.id === tab && n.group === id), marked = inside && !open; // folded: the group shows where you are
            return <Fragment key={id}>
              <button className="lk-nav-item" title={mini ? label : undefined} onClick={() => setGroupsOpen({ ...groupsOpen, [id]: !open })} aria-expanded={open} style={{
                display: "flex", alignItems: "center", gap: 12, padding: "7px 10px", minHeight: 44, border: "none", borderRadius: 10, cursor: "pointer",
                fontSize: 14, fontWeight: inside ? 600 : 500, textAlign: "left",
                background: marked ? t.selected : "transparent", color: t.text
              }}
                onMouseEnter={(e) => { if (!marked) e.currentTarget.style.background = t.hover; }}
                onMouseLeave={(e) => { if (!marked) e.currentTarget.style.background = "transparent"; }}>
                {tile(Icon, { id }, 30)} <span style={{ lineHeight: 1.25 }}>{label}</span>
                <ChevronDown className="lk-nav-arrow" size={16} color={t.sub} style={{ marginLeft: "auto", flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform var(--lk-base) var(--lk-move)" }} />
              </button>
              <Expand open={open}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>{NAV.map((n, i) => n.group === id && item(n, i))}</div>
              </Expand>
            </Fragment>;
          };
          return <>
            {item(NAV[0], 0)}
            {NAV.some((n) => /score|fms/.test(n.group)) && title("Performance")}
            {mayGroup.score && group("score", "Score", Gauge)}
            {mayGroup.fms && group("fms", "FMS", Workflow)}
            {title("Work")}
            {NAV.map((n, i) => (n.id === "systems" || n.form) && item(n, i))}
            {mayGroup.bot && group("bot", "Marketing Automation Bot", Bot)}
            {isAdmin && title("Admin")}
            {NAV.map((n, i) => n.id === "erp" && item(n, i))}
            {isAdmin && group("users", "User Management", UserPlus)}
            {NAV.map((n, i) => n.id === "connectors" && item(n, i))}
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
          Live database, auto-refresh every 5 min.
        </div>
        <div className="lk-side-note" style={{
          marginTop: 10, padding: 13, borderRadius: 12, background: t.hover,
          fontSize: 11.5, color: t.sub, lineHeight: 1.5
        }}>
          © 2026 Bhaskar Silk Mills Pvt. Ltd. All Rights Reserved.
          <div style={{ marginTop: 6, fontWeight: 600, color: t.primary }}>Made by Shivam Sengar</div>
        </div>
      </aside>
      <Reveal open={sidebar} ms={250}><div className="lk-backdrop" onClick={() => setSidebar(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", backdropFilter: "blur(2px)", zIndex: 55 }} /></Reveal>

      {/* MAIN */}
      <div className="lk-maincol" style={{
        display: "flex", flexDirection: "column", minWidth: 0,
        marginLeft: 256, paddingTop: 69
      }}>
        {/* TOPBAR */}
        <header className="lk-header" style={{
          display: "flex", alignItems: "center", gap: 16, padding: "12px 24px",
          background: t.card,
          borderBottom: `1px solid ${t.border}`, position: "fixed", top: 0, left: 256, right: 0, zIndex: 50
        }}>
          <button onClick={() => setSidebar(true)} aria-label="Open menu" aria-expanded={sidebar} className="lk-mobtog" style={{ border: "none", background: "transparent", color: t.text, cursor: "pointer", padding: 4 }}>
            <MenuIcon open={sidebar} />
          </button>
          <div className="lk-search" style={{
            display: "flex", alignItems: "center", gap: 9, background: t.hover,
            borderRadius: 10, padding: "0 14px", minHeight: 44, flex: 1, maxWidth: 440,
            visibility: mayGroup.score || tab === "home" ? undefined : "hidden"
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
                width: 44, height: 44, borderRadius: "50%", display: "grid", placeItems: "center"
              }}>
              <Spin busy={refreshing}><RefreshCw size={16} /></Spin>
            </button>
            {isAdmin && (
              <button className={tab === "home" ? "lk-hover hm-sync-btn" : "lk-hover"} onClick={startSync} aria-label="Sync Now" disabled={!!sync?.running}
                title={sync?.running ? (sync.message || "Syncing…") : `Load latest data from the Google Sheet · ${lastSyncText}`}
                style={{
                  display: "flex", alignItems: "center", gap: 8, minHeight: 44, padding: "8px 18px", borderRadius: 22,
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
                padding: "8px 18px", minHeight: 44, borderRadius: 22, border: `1px solid ${t.border}`,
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
                position: "relative", display: "grid", placeItems: "center", width: 44, height: 44, borderRadius: "50%",
                border: "none", background: "transparent", color: t.text, cursor: "pointer", padding: 0
              }}>
                <Bell size={20} />
                {toCheck > 0 && <span style={{
                  position: "absolute", top: 3, right: 1, minWidth: 17, height: 17, padding: "0 4px", boxSizing: "border-box",
                  borderRadius: 9, background: "var(--ui-pending)", color: t.onButton, fontSize: 10.5, fontWeight: 700, lineHeight: "17px", textAlign: "center"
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
            <button className="ui-icon-btn line" onClick={turnTheme} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}>
              <span key={dark ? "sun" : "moon"} className="lk-theme-icon">{dark ? <Sun size={18} /> : <Moon size={18} />}</span>
            </button>
            <div style={{ position: "relative" }}>
              <button onClick={() => setUserMenu(!userMenu)} aria-expanded={userMenu} aria-label="Account: logout" title="Account and logout" style={{
                display: "flex", alignItems: "center", gap: 8,
                border: "none", background: "transparent", cursor: "pointer", padding: 0
              }}>
                <div style={{
                  width: 44, height: 44, borderRadius: "50%", background: t.button,
                  color: t.onButton, display: "grid", placeItems: "center", fontWeight: 600, fontSize: 13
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
          display: tab === "home" ? "none" : "flex" /* Home has its own heading */, flexWrap: "wrap", gap: 16, padding: "24px 24px 4px",
          alignItems: "center", justifyContent: "space-between",
          position: "relative", zIndex: 30
        }}>
          <PageHeader key={tab} onBack={place.atHome ? null : place.back}
            title={`${isFms ? "FMS · " : isBot ? "Bot · " : ""}${page?.label || "No access"}`}
            text={tab.startsWith("a-") ? "People, roles and systems of this dashboard" : isBot ? "WhatsApp, chats and campaigns from BSM Automation" : tab === "doers" ? "Who is Active and who is Inactive" : tab === "connectors" ? "What the dashboard is connected to" : tab === "erp" ? "Daily production and lot inward from the ERP" : isFms ? "Every number comes from the FMS sheets, 0 is the best score" : !mayGroup.score ? "The systems that are ON for you" : `${kpis.records ? fmt(kpis.records) : 0} records in view · work up to today`} />
          {/* the filters and the score cards say nothing about the systems */}
          {withScores && <div className={`lk-filters${filtersOpen ? " open" : ""}`} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <button className="lk-filter-toggle" tabIndex={window.matchMedia("(max-width:640px),(max-width:950px) and (max-height:500px)").matches ? 0 : -1} onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: t.sub, fontWeight: 500, fontFamily: "inherit" }}>
              <Filter size={15} /> Filters
              {(() => {
                const n = fDept.length + fStatus.length + (fScore ? 1 : 0) + (search ? 1 : 0) + (dateRange.start ? 1 : 0);
                return n ? <span key={n} className="lk-appear" style={{
                  marginLeft: 2, minWidth: 18, height: 18, borderRadius: 9, padding: "0 5px",
                  background: t.button, color: t.onButton, fontSize: 11, fontWeight: 700,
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
          {withScores && <Totals kpis={kpis} onPeople={tab === "emp" ? undefined : () => place.go({ tab: "emp" })} />}

          {/* TAB CONTENT */}
          <Page key={isBot ? "bot" : tab}>
          {!allowed && <Panel t={t}><div role="alert" style={{ padding: "30px 10px", textAlign: "center" }}>
            <strong style={{ fontSize: 17 }}>You cannot open this page</strong>
            <p style={{ margin: "8px 0 16px", color: t.sub, fontSize: 14 }}>It does not exist, or your Admin has not given you access to it.</p>
            <button className="lk-hover" onClick={() => place.go({ tab: "home" })} style={{ minHeight: 42, padding: "9px 18px", borderRadius: 10, border: "none", background: t.button, color: t.onButton, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>Go to Home</button>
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
              ui={{ Panel, KpiCard, tone: TONES }} />
          </Suspense>}
          {tab === "dept" && <DepartmentPage depts={deptAgg} people={empAgg} api={api} openCase={openCase} />}
          {(tab === "deptTop" || tab === "deptLow") && <ScorerPage key={tab} top={tab === "deptTop"} list={tab === "deptTop" ? deptTopList : deptLowList} openCase={openCase} />}
          {tab === "doers" && <Doers doers={doers} error={doersError} onRetry={loadDoers} busy={statusBusy} onSet={setEmployeeStatus} />}

          {tab === "emp" && <EmployeePage rows={sorted} total={empAgg.length} quick={quick} setQuick={setQuick} sort={{ key: sort.key, down: sort.dir === "desc" }} onSort={({ key, down }) => setSort({ key, dir: down ? "desc" : "asc" })}
            datesOf={datesOfDoer} api={api} openCase={openCase} status={{ busy: statusBusy, onSet: isAdmin ? setEmployeeStatus : null }} />}
          {tab === "monthly" && <MonthlyPage months={MONTHLY} groups={scoringData} view={scoringView} setView={setScoringView} t={t} />}
          {tab === "yearly" && <YearlyPage years={YEARLY} year={activeYear} setYear={setSelYear} people={yearEmployees} t={t} />}
          {tab === "form" && <Frame key="form" src={FORM_URL} title="Employee Form" t={t} />}

          {tab === "survey" && <Frame key="survey" src={SURVEY_URL} title="Customer Survey" t={t} />}
          {tab === "scores" && <SummaryPage rows={scoreSummarySorted} sort={{ key: scoreSort.key, down: scoreSort.dir === "desc" }} onSort={({ key, down }) => setScoreSort({ key, dir: down ? "desc" : "asc" })} months={MONTHLY} t={t} />}
          {tab === "board" && <BoardPage top={top10} bottom={bottom10} openCase={openCase} leader={newLeader} leaderSeen={leaderSeen} t={t} />}
          <DoerCase key={tab} open={doerCase} setOpen={setDoerCase} api={api} />
          {tab === "connectors" && isAdmin && <Connectors t={t} Panel={Panel} api={api} onSync={startSync} syncing={!!sync?.running} syncedAt={sync?.running ? "" : sync?.last?.finishedAt} formUrl={FORM_URL} surveyUrl={SURVEY_URL} onFms={() => place.go({ tab: FMS_PAGES[0][0] })} onErp={() => place.go({ tab: "erp" })} />}
          {tab === "erp" && isAdmin && <Erp t={t} Panel={Panel} KpiCard={KpiCard} api={api} exportRef={erpExport} />}
          {tab.startsWith("a-") && isAdmin && <Suspense fallback={<Bones label="Opening the Admin Panel…" />}>
            <AdminPanel tab={tab} path={place.type} t={t} dark={dark} api={api} me={user} depts={deptOptions} employees={allEmployees}
              go={(id, type = "", quiet) => (quiet ? place.swap : place.go)({ tab: id, type })} say={(text, bad) => sayAboutSync(bad ? `Not saved: ${text}` : text)} />
          </Suspense>}
          </>}
          </Page>
          {withScores && <Card title="AI Analytics"><ul className="sc-tips">{insights.map((x, i) => <li key={i} className={x.type}><Sparkles size={17} aria-hidden="true" /><span>{x.text}</span></li>)}</ul></Card>}
          {withScores && <CorrectionCard onOpen={openCorrection} />}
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
                background: t.button, color: t.onButton, boxShadow: "0 6px 20px rgba(26,115,232,.4)",
                display: "grid", placeItems: "center", zIndex: 40
              }}>
              <ArrowUp size={20} />
            </button>
          </Reveal>
        </main>
      </div>
    </div>
    </DataStamp.Provider>
  );
}