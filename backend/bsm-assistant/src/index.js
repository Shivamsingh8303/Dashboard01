'use strict';
/**
 * BSM Assistant - script answer engine (plain Node.js, no dependencies).
 * Usage: see README.md. Returns null when not sure, so the AI can answer.
 */
const BANK = {
  WELCOME: require('./answers/welcome'),
  COMPANY: require('./answers/company'),
  SCORING: require('./answers/scoring'),
  REPORTS: require('./answers/reports')
};

const BSM_CFG = {
  TZ: 'Asia/Kolkata',
  DAY_HISTORY: 100,          // day-wise rows kept; months are kept for all time
  REFRESH_MINUTES: 60,       // how often scoring rows are read again
  GREEN: -25, YELLOW: -40,   // 0..-25 green, ..-40 yellow, below red
  EXCELLENT: -10, CRITICAL: -60,
  ADD_NEXT_TIP: true,
  ANSWER_UNCLEAR: false,     // true = also answer when the question is not understood
  USERS: {}                  // for "my score": { 'name@bhaskarsilkmills.in': 'SHIVAM_8374' }
};

let source = {}, summary = null, builtAt = 0, building = null, now = () => new Date();
const lastPick = new Map();

/**
 * createAssistant({ getScoringRows, getTaskRows, getFeedbackRows, config })
 * Each get... function returns an array, or a promise of one. Shapes are in README.md.
 */
function createAssistant(options) {
  options = options || {};
  if (typeof options.getScoringRows !== 'function') throw new Error('createAssistant needs getScoringRows()');
  source = options; summary = null; builtAt = 0; building = null; lastPick.clear();
  Object.assign(BSM_CFG, options.config || {});
  now = options.now || (() => new Date());
  return { reply: bsmReply, refresh: refresh, config: BSM_CFG };
}

/** Reads scoring rows once and keeps small day and month totals in memory. */
function refresh() {
  if (building) return building;
  building = (async () => {
    const rows = await source.getScoringRows(), today = bsmToday_(), cut = bsmAdd_(today, -BSM_CFG.DAY_HISTORY), agg = {}, d = { D: [], M: [], people: [], names: {} }, seen = {};
    for (const r of rows) {
      const name = String(r.name || '').trim(), dept = String(r.dept || '').trim(), active = r.active === true || /^active$/i.test(String(r.active).trim());
      if (!name || !active) continue;
      if (!seen[name + '|' + dept]) { seen[name + '|' + dept] = 1; d.people.push({ name, dept }); (d.names[name] = d.names[name] || []).push(dept); }
      const day = bsmIso_(r.date), p = toNum(r.planned);
      if (!day || day > today || !(p > 0)) continue;
      const keys = [['M', day.slice(0, 7)]];
      if (day >= cut) keys.push(['D', day]);
      for (const k of keys) {
        const id = k.join('|') + '|' + name + '|' + dept, a = agg[id] || (agg[id] = [k[0], k[1], name, dept, 0, 0, 0, 0]);
        a[4] += p; a[5] += toNum(r.done); a[6] += toNum(r.late); a[7] += toNum(r.ontime);
      }
    }
    Object.values(agg).forEach(a => d[a[0]].push(a));
    if (!d.M.length) throw new Error('getScoringRows() gave no usable rows. Check the field names and that active is "Active" or true.');
    summary = d; builtAt = now().getTime();
  })().finally(() => { building = null; });
  return building;
}
function toNum(x) { const n = Number(String(x === null || x === undefined ? '' : x).replace(/,/g, '')); return isNaN(n) ? 0 : n; }

/* ================= MAIN ================= */
async function bsmReply(message, user) {
  user = user || {};
  var raw = String(message || '').trim(), q = raw.toLowerCase().replace(/[?!,;:"]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return null;
  var ctx = { q: q, lang: bsmLang_(raw), user: user, words: q.split(' ').length };
  try { return await bsmRoute_(ctx); }
  catch (e) {
    console.error('bsmReply: ' + (e && e.stack || e));
    return bsmSay_(ctx, 'REPORTS', 'error', {});
  }
}

async function bsmRoute_(c) {
  var q = c.q, has = function (re) { return re.test(q); }, m;

  // greeting only, or greeting followed by a question
  var g = q.match(/^(good (morning|afternoon|evening)|gm|suprabhat|hi+|hy+|he+y+|hel+o+|namaste|namaskar|ram ram|jai shree krishna|hii+)\b[\s.]*(sir|ji|bhai|there|bsm|everyone)?[\s.]*/);
  if (g) {
    var rest = q.slice(g[0].length);
    if (!rest || /this side|^i am |^main .* hoon/.test(rest)) {
      var part = g[2] || (/^(gm|suprabhat)$/.test(g[1]) ? 'morning' : null), hr = Number(bsmParts_().hour);
      if (!part) part = Math.random() < 0.5 ? 'hello' : hr < 5 || hr >= 21 ? 'night' : hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening';
      return bsmSay_(c, 'WELCOME', part, {}, null, ['Top 10 this month', 'Aaj ka summary', 'Department wise score', 'Help']);
    }
    c.q = q = rest; c.words = q.split(' ').length;
  }

  // date and time
  if (c.words <= 12 && has(/\b(time kya|kya time|what time|time now|kitne baje|current time|samay kya)\b|date aur time|date and time/)) return bsmSay_(c, 'REPORTS', 'time', bsmNow_());
  if (c.words <= 10 && has(/(today'?s|aaj|what).*\b(date|tareekh|tarikh|day is it)\b|^(date|tareekh)( today| kya hai)?$/)) return bsmSay_(c, 'REPORTS', 'date', bsmNow_());

  // system requests
  if ((m = q.match(/\br\s?-\s?(\d{1,5})\b/))) return bsmTask_(c, 'R-' + m[1]);
  if (has(/(open|pending|baaki|status|kitn[ae]|list|how many|summary).*(requests?|tickets?|system correction|mis tasks?)|(requests?|tickets?|system correction).*(open|pending|status|baaki|list|summary)/)) return bsmTasks_(c);

  // people and departments in the question
  var data = await bsmLoad_(), e = bsmEntities_(c, data);
  var found = e.people.length || e.ambiguous.length || e.dept;

  // fixed answers
  var anyEntity = { formula: 0, lights: 0, improve: 0, ideas: 0, data_fresh: 0, meeting: 0, help: 0, motivate: 0, praise_bot: 0, okay: 0, slow: 0, rude: 0, export_file: 0, first_time: 0 };
  if (c.words <= 16) {
    var bank = bsmBank_(), groups = ['SCORING', 'COMPANY', 'REPORTS', 'WELCOME'];
    for (var i = 0; i < groups.length; i++) for (var t in bank[groups[i]]) {
      var x = bank[groups[i]][t];
      if (!x.q || (found && t in anyEntity && !(t === 'improve' && /\bhow\b|kaise|tips/.test(q))) || (x.need && !x.need.test(q))) continue;
      if (t === 'praise_bot' && c.words > 5) continue;
      if (x.q.some(function (re) { return re.test(q); })) return bsmSay_(c, groups[i], t, { fresh: bsmFresh_() });
    }
  }

  var per = bsmPeriod_(q);
  if (has(/\b(feedback|crm)\b/) && !has(/leader|canteen/)) return bsmCrm_(c, per, e, data);
  if (c.words > 18 || per.unsupported) return null;

  if (has(/\b(my|mera|meri|mere|apna)\b/) && !found) {
    var mine = BSM_CFG.USERS[String(c.user.email || '').toLowerCase()];
    if (!mine) return null;
    e.people = [mine]; found = true;
  }
  if (e.ambiguous.length && e.people.length < 2) return bsmSay_(c, 'SCORING', 'ambiguous', { names: e.ambiguous.join(', ') }, null, e.ambiguous.slice(0, 4).map(function (n) { return n + ' score'; }));

  var scoreWord = has(/scor|perform|report|summary|rank|position|pending|baaki|late|on.?time|complet|kaam|work|result|record|status|trend|progress|hisaab/);

  // compare two people
  if (e.people.length >= 2) return bsmCompare_(c, per, e.people, data, 'name');
  if (e.depts.length >= 2 && !e.people.length) return bsmCompare_(c, per, e.depts, data, 'dept');
  if (found && !scoreWord && !per.given && e.leftover.length > 1 && !has(/draft|remind|praise|appreciat|team|members|kaun/)) return null;

  if (e.people.length || e.dept) return bsmOne_(c, per, e, data);

  if (has(/(how many|kitne|total|count).*(employee|people|log|staff|worker)/)) {
    var ds = {}; data.people.forEach(function (p) { ds[p.dept] = 1; });
    return bsmSay_(c, 'REPORTS', 'emp_count', { n: Object.keys(data.names).length, depts: Object.keys(ds).length });
  }
  // unknown name
  if (scoreWord && e.leftover.length && e.leftover.length <= 2 && c.words <= 8) return bsmSay_(c, 'SCORING', 'not_found', { word: e.leftover.join(' ') });
  return bsmCompany_(c, per, data, scoreWord);
}

/* ================= ONE PERSON / DEPARTMENT ================= */
function bsmOne_(c, per, e, data) {
  var q = c.q, isDept = !e.people.length, key = isDept ? e.dept : e.people[0];
  var rank = bsmRank_(data, per, isDept ? 'dept' : 'name'), s = bsmStats_(data, per, isDept ? { dept: key } : { name: key });
  s.who = isDept ? key : bsmNice_(key);
  s.dept = isDept ? key : data.names[key].join(' / ');
  s.period = bsmPer_(per, c.lang);
  var pos = rank.map(function (r) { return r.key; }).indexOf(key);
  s.rank = pos + 1; s.total = rank.length;
  var team = isDept ? bsmRank_(data, per, 'name', key) : [];

  if (isDept && /\b(team|members|kaun kaun|who (all )?(is|are) in|employees|names)\b/.test(q)) {
    var n = data.people.filter(function (p) { return p.dept === key; }).map(function (p) { return bsmNice_(p.name); });
    return bsmSay_(c, 'REPORTS', 'dept_members', { who: key, n: n.length, names: n.join(', ') });
  }
  if (!s.p) return bsmSay_(c, 'SCORING', 'no_activity', s, null, [s.who + ' last month', s.who + ' last 30 days']);
  s.top1 = team.length ? bsmNice_(team[0].key) : ''; s.low1 = team.length ? bsmNice_(team[team.length - 1].key) : '';

  var table = isDept ? bsmTable_(team, 'Employee') : bsmHistory_(data, per, key), tips = [s.who + ' pending', s.who + ' trend', s.who + ' last month'];
  if (/draft|remind|message|yaad dila/.test(q)) return bsmSay_(c, 'REPORTS', s.pend > 0 && !/praise|appreciat|tareef|badhai/.test(q) ? 'draft_pending' : 'draft_praise', s);
  if (/praise|appreciat|tareef|badhai/.test(q)) return bsmSay_(c, 'REPORTS', 'draft_praise', s);
  if (/trend|progress|improv|sudhar|compare|pehle se|growth/.test(q)) return bsmTrend_(c, per, key, isDept, data, s);
  if (/\brank|position|number par|sthan/.test(q)) return bsmSay_(c, 'SCORING', 'rank', s, table, tips);
  if (/pending|baaki|baki|not done/.test(q)) return bsmSay_(c, 'REPORTS', s.pend > 0 ? 'pending_person' : 'pending_zero', s, table, tips);
  if (/on.?time|time par/.test(q)) return bsmSay_(c, 'REPORTS', 'ontime_person', s, table, tips);
  if (/\blate\b|\bder\b|delay/.test(q)) return bsmSay_(c, 'REPORTS', s.l > 0 ? 'late_person' : 'late_zero', s, table, tips);
  if (/complet|percent|%/.test(q)) return bsmSay_(c, 'REPORTS', 'completion', s, table, tips);
  if (/report|summary|detail|perform|hisaab/.test(q) || !/scor/.test(q)) return bsmSay_(c, 'REPORTS', isDept ? 'report_dept' : 'report_person', s, table, tips);
  if (isDept) return bsmSay_(c, 'SCORING', 'dept_score', s, table, tips);
  var v = s.v, band = v > -0.005 ? 's_perfect' : v >= BSM_CFG.EXCELLENT ? 's_excellent' : v >= BSM_CFG.GREEN ? 's_good' : v >= BSM_CFG.YELLOW ? 's_average' : v >= BSM_CFG.CRITICAL ? 's_weak' : 's_critical';
  return bsmSay_(c, 'SCORING', band, s, table, tips);
}

function bsmTrend_(c, per, key, isDept, data, s) {
  var pr = bsmPrev_(per), f = isDept ? { dept: key } : { name: key }, b = pr.unsupported ? { p: 0 } : bsmStats_(data, pr, f);
  if (!b.p) return bsmSay_(c, 'SCORING', 'no_activity', { who: s.who, period: bsmPer_(pr, c.lang) });
  var d = s.v - b.v;
  return bsmSay_(c, 'SCORING', Math.abs(d) < 0.5 ? 'trend_same' : d > 0 ? 'trend_up' : 'trend_down',
    { who: s.who, cur: s.score, prev: b.score, curp: bsmPer_(per, c.lang), prevp: bsmPer_(pr, c.lang), diff: bsmNum_(Math.abs(d)) },
    { columns: ['Period', 'Score', 'Planned', 'Done', 'On time', 'Late', 'Pending', 'Completion %'], rows: [bsmRow_(bsmPer_(pr, 'en'), b), bsmRow_(bsmPer_(per, 'en'), s)] });
}

function bsmCompare_(c, per, names, data, by) {
  var nice = by === 'dept' ? String : bsmNice_;
  var st = names.slice(0, 5).map(function (n) { var s = bsmStats_(data, per, by === 'dept' ? { dept: n } : { name: n }); s.key = n; s.dept = by === 'dept' ? '' : data.names[n][0]; return s; });
  var empty = st.filter(function (s) { return !s.p; });
  if (empty.length) return bsmSay_(c, 'SCORING', 'no_activity', { who: nice(empty[0].key), period: bsmPer_(per, c.lang) });
  st.sort(function (x, y) { return y.v - x.v; });
  var a = st[0], b = st[1], tie = Math.abs(a.v - b.v) < 0.05;
  return bsmSay_(c, 'SCORING', tie ? 'compare_tie' : 'compare', { a: nice(a.key), b: nice(b.key), ascore: a.score, bscore: b.score, apct: a.pct, bpct: b.pct,
    winner: nice(a.key), gap: bsmNum_(a.v - b.v), period: bsmPer_(per, c.lang) }, bsmTable_(st, by === 'dept' ? 'Department' : 'Employee'));
}

/* ================= WHOLE COMPANY ================= */
function bsmCompany_(c, per, data, scoreWord) {
  var q = c.q, rep = 'REPORTS', people, m = q.match(/\btop\s*(\d{1,3})|\bbottom\s*(\d{1,3})|(\d{1,3})\s*(employee|people|log|performer|naam|worst|best)/);
  var n = Math.min(Number(m && (m[1] || m[2] || m[3])) || 10, 50), s = bsmStats_(data, per, {});
  s.period = bsmPer_(per, c.lang);
  var topQ = /\btop\b|best|leader|sabse (achh?a|aage|upar)|highest|\d+ (employee|people|performer)/.test(q), lowQ = /bottom|worst|lowest|weak|sabse (kam|neeche|kharab)|poor|kamzor/.test(q);
  var deptQ = /dep(ar)?t(ment)?s?\b|vibhag/.test(q), pendQ = /pending|baaki|baki/.test(q), lateQ = /\blate\b|delay|\bder\b/.test(q);
  if (!(topQ || lowQ || deptQ || scoreWord || (per.given && c.words <= 4))) return BSM_CFG.ANSWER_UNCLEAR ? bsmSay_(c, rep, 'unclear', {}) : null;
  if (!s.p) return bsmSay_(c, 'SCORING', 'no_data', { period: s.period }, null, ['Kal ka report', 'Last month summary']);

  var depts = bsmRank_(data, per, 'dept');
  if (deptQ && !pendQ && !lateQ) {
    var v = { n: depts.length, period: s.period, top1: depts[0].key, top1score: depts[0].score, low1: depts[depts.length - 1].key, low1score: depts[depts.length - 1].score };
    return bsmSay_(c, rep, topQ && !m ? 'best_dept' : 'dept_list', v, bsmTable_(depts, 'Department'), depts.slice(-3).map(function (d) { return d.key + ' report'; }));
  }
  people = bsmRank_(data, per, 'name');
  if (pendQ || lateQ) {
    var f = pendQ ? 'pend' : 'l', l = people.filter(function (x) { return x[f] > 0; }).sort(function (x, y) { return y[f] - x[f]; }).slice(0, n);
    if (!l.length) return bsmSay_(c, rep, pendQ ? 'pending_zero' : 'late_zero', bsmMix_(s, { who: 'Company' }));
    return bsmSay_(c, rep, pendQ ? 'pending_list' : 'late_list', bsmMix_(s, { n: l.length, top1: bsmNice_(l[0].key), top1score: bsmInt_(l[0][f]) }), bsmTable_(l, 'Employee'), [bsmNice_(l[0].key) + ' draft reminder', 'Score formula']);
  }
  if (topQ || lowQ) {
    var list = (lowQ ? people.slice().reverse() : people).slice(0, n);
    return bsmSay_(c, rep, lowQ ? 'bottom' : 'top', { n: list.length, period: s.period, top1: bsmNice_(list[0].key), top1score: list[0].score }, bsmTable_(list, 'Employee'));
  }
  s.top1 = depts[0].key; s.low1 = depts[depts.length - 1].key;
  var days = bsmDays_(per), kind = !/report/.test(q) ? (s.v >= BSM_CFG.GREEN ? 'sum_good' : s.v >= BSM_CFG.YELLOW ? 'sum_mid' : 'sum_low') : /week|hafta|hafte/.test(q) ? 'report_weekly' : /month|mahin/.test(q) || per.kind === 'month' && !/daily/.test(q) ? 'report_monthly' : days === 1 ? 'report_daily' : 'sum_mid';
  if (kind === 'sum_mid' && /report/.test(q)) kind = s.v >= BSM_CFG.GREEN ? 'sum_good' : s.v >= BSM_CFG.YELLOW ? 'sum_mid' : 'sum_low';
  return bsmSay_(c, rep, kind, s, bsmTable_(depts, 'Department'), ['Top 10', 'Pending list', 'Late list']);
}

/* ================= SYSTEM REQUESTS ================= */
async function bsmTaskRows_() {
  if (!source.getTaskRows) return null;
  return (await source.getTaskRows()).filter(function (r) { return /^R-\d+/i.test(String(r.id || '').trim()) && !r.deleted; }).map(function (r) {
    var o = {}; ['id', 'raised', 'dept', 'priority', 'system', 'description', 'doer', 'plan', 'completed', 'status'].forEach(function (k) {
      var v = r[k]; o[k] = v === null || v === undefined ? '' : v instanceof Date ? bsmFmt_(bsmIso_(v)) : String(v).trim();
    }); return o;
  });
}
async function bsmTask_(c, id) {
  var all = await bsmTaskRows_(), na = '-';
  if (!all) return null;
  var r = all.filter(function (x) { return x.id.toUpperCase() === id; })[0];
  if (!r) return bsmSay_(c, 'REPORTS', 'task_notfound', { id: id });
  return bsmSay_(c, 'REPORTS', 'task_found', { id: id, status: r.status || na, system: r.system || na, doer: r.doer || na, raised: r.raised || na, plan: r.plan || na },
    { columns: ['Field', 'Detail'], rows: [['Department', r.dept], ['Request', r.description], ['Priority', r.priority], ['Completed on', r.completed]] });
}
async function bsmTasks_(c) {
  var r = await bsmTaskRows_();
  if (!r) return null;
  var k = { done: 0, cancel: 0, running: 0, pend: 0 }, open = [];
  r.forEach(function (x) {
    var s = x.status.toLowerCase();
    if (/^done/.test(s)) k.done++; else if (/^cancel/.test(s)) k.cancel++; else { open.push(x); if (/^run/.test(s)) k.running++; else k.pend++; }
  });
  var v = bsmMix_(k, { total: r.length, open: open.length, oldest: open.length ? open[0].id : '' });
  if (!open.length) return bsmSay_(c, 'REPORTS', 'task_none', v);
  var openQ = /open|pending|baaki|list/.test(c.q), show = openQ ? open.slice(0, 30) : open.slice(-10).reverse();
  return bsmSay_(c, 'REPORTS', openQ ? 'task_open' : 'task_summary', v, { columns: ['ID', 'Date', 'Department', 'System', 'Doer', 'Status'], rows: show.map(function (x) { return [x.id, x.raised, x.dept, x.system, x.doer, x.status]; }) });
}

/* ================= CRM FEEDBACK ================= */
async function bsmCrm_(c, per, e, data) {
  if (!source.getFeedbackRows) return null;
  var rows = await source.getFeedbackRows(), mas = c.q.match(/\b(avinash|bablu|guddu|kalpesh|kunal|manish|ravi|gajendra|rajesh|yogesh|riptesh)\b/), cnt = {}, total = 0;
  if (!mas && e.people.length) return null;
  rows.forEach(function (r) {
    var d = bsmIso_(r.date);
    if (!d || d < per.from || d > per.to || (mas && String(r.master).toLowerCase().indexOf(mas[1]) < 0)) return;
    var s = String(r.status || '').trim() || 'Not updated yet'; cnt[s] = (cnt[s] || 0) + 1; total++;
  });
  var p = bsmPer_(per, c.lang);
  if (!total) return bsmSay_(c, 'REPORTS', 'crm_none', { period: p });
  var l = Object.keys(cnt).map(function (k) { return [k, cnt[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  var sum = function (re) { return l.reduce(function (t, x) { return t + (re.test(x[0]) ? x[1] : 0); }, 0); };
  return bsmSay_(c, 'REPORTS', mas ? 'crm_master' : 'crm_summary', { who: mas ? mas[1].charAt(0).toUpperCase() + mas[1].slice(1) + ' Master' : '', period: p, total: total, top1: l[0][0], top1score: l[0][1],
    positive: sum(/positive/i), noanswer: sum(/not rec/i), issues: sum(/issue|related/i) }, { columns: ['Status', 'Calls'], rows: l });
}

/* ================= NUMBERS ================= */
async function bsmLoad_() {
  if (!summary) await refresh();
  else if (now().getTime() - builtAt > BSM_CFG.REFRESH_MINUTES * 60000) refresh().catch(function (e) { console.error('BSM refresh failed, old data kept:', e.message); });
  return summary;
}
function bsmRows_(data, per) {
  return per.months ? data.M.filter(function (r) { return r[1] >= per.from.slice(0, 7) && r[1] <= per.to.slice(0, 7); })
                    : data.D.filter(function (r) { return r[1] >= per.from && r[1] <= per.to; });
}
function bsmSum_(rows) {
  var s = { p: 0, a: 0, l: 0, o: 0 };
  rows.forEach(function (r) { s.p += Number(r[4]); s.a += Number(r[5]); s.l += Number(r[6]); s.o += Number(r[7]); });
  s.pend = Math.max(0, s.p - s.a);
  var pc = function (x) { return s.p ? 100 * x / s.p : 0; };
  s.v = s.p ? -(pc(s.pend) + pc(s.l) / 2) : 0;                    // the company scoring formula
  s.score = bsmNum_(s.v); s.light = s.v >= BSM_CFG.GREEN ? '🟢' : s.v >= BSM_CFG.YELLOW ? '🟡' : '🔴';
  s.planned = bsmInt_(s.p); s.done = bsmInt_(s.a); s.late = bsmInt_(s.l); s.ontime = bsmInt_(s.o); s.pending = bsmInt_(s.pend);
  s.pct = bsmNum_(pc(Math.min(s.a, s.p))) + '%'; s.otpct = bsmNum_(pc(s.o)) + '%'; s.latepct = bsmNum_(pc(s.l)) + '%';
  s.losspend = bsmNum_(pc(s.pend)); s.losslate = bsmNum_(pc(s.l) / 2);
  s.ifcleared = bsmNum_(-pc(s.l) / 2);
  return s;
}
function bsmStats_(data, per, f) {
  return bsmSum_(bsmRows_(data, per).filter(function (r) { return (!f.name || r[2] === f.name) && (!f.dept || r[3] === f.dept); }));
}
function bsmRank_(data, per, by, dept) {
  var g = {}, i = by === 'dept' ? 3 : 2;
  bsmRows_(data, per).forEach(function (r) { if (!dept || r[3] === dept) (g[r[i]] = g[r[i]] || []).push(r); });
  return Object.keys(g).map(function (k) { var s = bsmSum_(g[k]); s.key = k; s.dept = by === 'dept' ? '' : g[k][0][3]; return s; })
    .sort(function (a, b) { return b.v - a.v || b.p - a.p; });
}
function bsmTable_(list, label) {
  var emp = label === 'Employee';
  return { columns: ['#', label].concat(emp ? ['Department'] : [], ['Score', 'Planned', 'Done', 'On time', 'Late', 'Pending', 'Completion %']),
    rows: list.map(function (s, i) { return [i + 1].concat(bsmRow_(emp ? bsmNice_(s.key) : s.key, s).reduce(function (o, x, j) { o.push(x); if (j === 0 && emp) o.push(s.dept || ''); return o; }, [])); }) };
}
function bsmRow_(first, s) { return [first, s.score, s.planned, s.done, s.ontime, s.late, s.pending, s.pct]; }
/** Day-wise for short periods, otherwise the last 6 months. */
function bsmHistory_(data, per, name) {
  var day = !per.months && bsmDays_(per) <= 31, g = {};
  (day ? bsmRows_(data, per) : data.M).forEach(function (r) { if (r[2] === name) (g[r[1]] = g[r[1]] || []).push(r); });
  var k = Object.keys(g).sort().reverse().slice(0, day ? 31 : 6);
  return { columns: [day ? 'Date' : 'Month', 'Score', 'Planned', 'Done', 'On time', 'Late', 'Pending', 'Completion %'],
    rows: k.map(function (x) { return bsmRow_(day ? bsmFmt_(x) : BSM_MON_[Number(x.slice(5)) - 1] + ' ' + x.slice(0, 4), bsmSum_(g[x])); }) };
}

/* ================= UNDERSTANDING ================= */
var BSM_MON_ = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var BSM_KNOWN_ = /^(a|an|the|of|for|in|to|me|my|is|are|was|and|or|vs|versus|with|give|show|tell|return|get|find|please|pls|plz|sir|ji|bhai|master|madam|what|whats|who|how|many|which|all|total|overall|company|bsm|team|members?|scores?|scoring|performance|performers?|performer|report|reports|summary|rank|ranking|position|pending|late|on|on-time|time|ontime|done|completion|complete|percentage|percent|work|works|task|tasks|activity|activities|result|record|status|trend|progress|detail|details|list|top|bottom|best|worst|lowest|highest|low|last|past|previous|this|current|today|todays|yesterday|days?|weeks?|months?|quarters?|years?|daily|weekly|monthly|yearly|wise|department|departments|dept|employee|employees|people|from|till|date|now|ka|ki|ke|ko|kya|hai|hain|tha|thi|the|kaun|kaise|kaisa|kaisi|kitna|kitne|kitni|kiska|kis|batao|btao|bataiye|btaiye|bata|do|dikhao|dikha|dikhaiye|dedo|dijiye|chahiye|mein|main|mai|m|se|aur|par|pe|abhi|tak|aaj|kal|is|iss|us|pichhle|pichle|pichla|pichhla|mahina|mahine|hafte|hafta|din|saal|sabse|sab|sabka|zyada|kam|accha|achha|acha|upar|neeche|aage|baaki|baki|kaam|mera|meri|mere|behtar|better|compare|comparison|between|draft|reminder|message|praise|appreciation|graph|chart|data|check|see|want|need|can|you|i|it|did|does|has|have|hua|hue|hui|raha|rahe|ho|gaya|kar|karo|nikalo|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|\d+|r)$/;

function bsmEntities_(c, data) {
  var q = ' ' + c.q.replace(/[^a-z0-9&_ ]/g, ' ').replace(/\s+/g, ' ') + ' ', out = { people: [], ambiguous: [], dept: null, depts: [], leftover: [] }, used = {};
  // departments first; "master" departments are handled as people
  var alias = [['C Store', /\bc ?store\b/], ['M STORE', /\bm ?store\b|maintenance store/], ['MARKET & SALES', /\bmarket(ing)?\b( ?(&|and) ?sales)?|\bsales\b/], ['ACCOUNT', /\baccounts?\b/], ['ENERGY SAVING', /energy( saving)?/]], depts = {};
  data.people.forEach(function (p) { if (!/master/i.test(p.dept)) depts[p.dept] = 1; });
  if (/excel|pdf|download|print|export (to|this|kar|the)\b/.test(c.q)) delete depts.Export;
  alias.forEach(function (a) { if (depts[a[0]] && a[1].test(q)) { out.depts.push(a[0]); q = q.replace(a[1], ' '); } });
  Object.keys(depts).sort(function (a, b) { return b.length - a.length; }).forEach(function (d) {
    var k = ' ' + d.toLowerCase() + ' ';
    if (q.indexOf(k) >= 0) { out.depts.push(d); q = q.replace(k, ' '); }
  });
  out.dept = out.depts[0] || null;
  // people: every word that matches a name; more matching words = better match
  var hits = Object.keys(data.names).map(function (n) {
    var full = n.toLowerCase().replace(/\s+/g, ' ').trim(), parts = full.split(/[_ ]+/).filter(function (w) { return w.length > 1; }), core = parts.filter(function (w) { return !/^(bhai|master|ji|sir|singh|\d+)$/.test(w); });
    var ok = core.filter(function (w) { return q.indexOf(' ' + w + ' ') >= 0; }), code = (full.match(/_(\d+)/) || [])[1];
    var exact = q.indexOf(' ' + full + ' ') >= 0 || code && (ok.length || code.length >= 4) && q.indexOf(' ' + code + ' ') >= 0;
    var extra = parts.filter(function (w) { return /^(bhai|master)$/.test(w) && ok.some(function (o) { return q.indexOf(' ' + o + ' ' + w + ' ') >= 0; }); }).length;
    ok.forEach(function (w) { used[w] = 1; }); if (exact && code) used[full] = used[code] = 1;
    if (exact && !ok.length) ok = [full];
    return { n: n, core: ok.sort().join(' '), s: ok.length || exact ? (exact ? 100 : 0) + ok.length * 10 + extra : 0 };
  }).filter(function (x) { return x.s; });
  var groups = {};
  hits.forEach(function (x) { x.core.split(' ').forEach(function (w) { (groups[w] = groups[w] || []).push(x); }); });
  Object.keys(groups).forEach(function (w) {
    var l = groups[w].sort(function (a, b) { return b.s - a.s; }), best = l.filter(function (x) { return x.s === l[0].s; });
    if (best.length > 1) { best.forEach(function (x) { if (out.ambiguous.indexOf(x.n) < 0) out.ambiguous.push(x.n); }); }
    else if (out.people.indexOf(l[0].n) < 0) out.people.push(l[0].n);
  });
  out.ambiguous = out.ambiguous.filter(function (n) { return out.people.indexOf(n) < 0; });
  if (out.people.length === 1 && out.ambiguous.length && /\b(vs|versus|aur|and|or|compare)\b/.test(q)) out.people = [];
  else if (out.people.length === 1 && out.people[0].split(/[_ ]/).length > 1 && hits.length > 1 && hits.filter(function (h) { return h.n === out.people[0]; })[0].s >= 20) out.ambiguous = [];
  out.leftover = q.trim().split(' ').filter(function (w) { return w && !BSM_KNOWN_.test(w) && !used[w]; });
  return out;
}

function bsmPeriod_(q) {
  var t = bsmToday_(), y = Number(t.slice(0, 4)), mo = Number(t.slice(5, 7)), m, P = function (a, b, kind) { return bsmMk_(a, b > t ? t : b, kind); };
  if (/day before yesterday|\bparso/.test(q)) return P(bsmAdd_(t, -2), bsmAdd_(t, -2), 'day');
  if (/\b(yesterday|yesterdays|kal)\b/.test(q)) return P(bsmAdd_(t, -1), bsmAdd_(t, -1), 'day');
  if (/\b(today|todays|aaj)\b|today's/.test(q)) return P(t, t, 'day');
  if ((m = q.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})\b/))) { var d = m[3] + '-' + bsm2_(m[2]) + '-' + bsm2_(m[1]); return P(d, d, 'day'); }
  if ((m = q.match(/\b(last|past|pichh?l[ea])\s+(\d{1,3})\s*(days?|din|weeks?|haft[ea]|months?|mahin[ea])?/)) && !/^\s*(employee|people|log)/.test(q.slice(m.index + m[0].length))) {
    var n = Number(m[2]), u = m[3] || 'day';
    if (/^(mon|mah)/.test(u)) return P(bsmMonth_(y, mo - n + 1)[0], t, 'months');
    return P(bsmAdd_(t, 1 - n * (/^(w|h)/.test(u) ? 7 : 1)), t, 'days');
  }
  var dow = (new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7, mon = bsmAdd_(t, -dow);   // week starts Monday
  if (/(last|past|previous|pichh?l[ea]) (week|haft[ea])/.test(q)) return P(bsmAdd_(mon, -7), bsmAdd_(mon, -1), 'week');
  if (/\b(this week|weekly|is hafte|iss hafte|week)\b/.test(q)) return P(mon, t, 'week');
  var r;
  if (/(last|past|previous|pichh?l[ea]) (month|mahin[ea])/.test(q)) { r = bsmMonth_(y, mo - 1); return P(r[0], r[1], 'month'); }
  if (/(last|previous|pichh?l[ea]) quarter/.test(q)) { r = Math.floor((mo - 1) / 3) * 3 + 1; return P(bsmMonth_(y, r - 3)[0], bsmMonth_(y, r - 1)[1], 'months'); }
  if (/quarter/.test(q)) return P(bsmMonth_(y, Math.floor((mo - 1) / 3) * 3 + 1)[0], t, 'months');
  if (/(last|previous|pichh?l[ea]) (year|saal)/.test(q)) return P((y - 1) + '-01-01', (y - 1) + '-12-31', 'months');
  if (/\b(this year|yearly|is saal|iss saal)\b/.test(q)) return P(y + '-01-01', t, 'months');
  if (/\b(overall|all time|till date|ab tak|total score)\b/.test(q)) return P('2024-04-01', t, 'all');
  if ((m = q.match(/\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b(?!\s+i\b)\s*(\d{4})?/))) {
    var k = BSM_MON_.map(function (x) { return x.toLowerCase(); }).indexOf(m[1].slice(0, 3)) + 1, yy = Number(m[m.length - 1]) || (k > mo ? y - 1 : y);
    r = bsmMonth_(yy, k); return r[0] > t ? { unsupported: true } : P(r[0], r[1], 'month');
  }
  r = P(bsmMonth_(y, mo)[0], t, 'month'); r.given = /this month|is mahine|iss mahine|monthly|current month/.test(q); return r;
}
function bsmMk_(from, to, kind) {
  var t = bsmToday_(), whole = from.slice(8) === '01' && (to === t || bsmAdd_(to, 1).slice(8) === '01');
  return { from: from, to: to, kind: kind, months: whole, given: true, unsupported: !whole && from < bsmAdd_(t, -BSM_CFG.DAY_HISTORY) };
}
function bsmPrev_(p) {
  if (p.kind === 'month') { var r = bsmMonth_(Number(p.from.slice(0, 4)), Number(p.from.slice(5, 7)) - 1); return bsmMk_(r[0], r[1], 'month'); }
  var n = bsmDays_(p); return bsmMk_(bsmAdd_(p.from, -n), bsmAdd_(p.from, -1), 'days');
}
function bsmPer_(p) {
  if (p.kind === 'all') return 'all time';
  if (p.kind === 'month') return BSM_MON_[Number(p.from.slice(5, 7)) - 1] + ' ' + p.from.slice(0, 4) + (p.to === bsmToday_() ? ' (till today)' : '');
  return p.from === p.to ? bsmFmt_(p.from) : bsmFmt_(p.from) + ' to ' + bsmFmt_(p.to);
}

/* ================= SPEAKING ================= */
function bsmBank_() { return BANK; }
function bsmPick_(group, topic, lang, who) {
  var l = BANK[group][topic][lang].split('\n'), i = Math.floor(Math.random() * l.length), k = (who || '') + '|' + topic + lang;
  if (l.length > 1 && lastPick.get(k) === i) i = (i + 1) % l.length;     // do not repeat the last answer
  if (lastPick.size > 5000) lastPick.clear();
  lastPick.set(k, i);
  return l[i];
}
function bsmSay_(c, group, topic, vars, table, suggestions) {
  var v = bsmMix_({ user: String(c.user.name || '').split(' ')[0] }, vars);
  var text = bsmPick_(group, topic, c.lang, c.user.email || c.user.name).replace(/\{(\w+)\}/g, function (_, k) { return v[k] === undefined || v[k] === null ? '' : String(v[k]); });
  if (!v.user) text = text.replace(/\s+ji(?=[!,.])/, '').replace(/^(\w+ )?,\s*/, '$1');
  text = text.replace(/\s+([,!.?])/g, '$1').replace(/,(?=[.!?])/g, '').replace(/^[,\s]+/, '').replace(/ {2,}/g, ' ').trim();
  if (table && BSM_CFG.ADD_NEXT_TIP && Math.random() < 0.3) text += '\n\n' + bsmPick_('REPORTS', 'next', c.lang, c.user.email || c.user.name);
  return { text: text, table: table || null, suggestions: suggestions || [], intent: topic, lang: c.lang, source: 'script' };
}
function bsmLang_(s) {
  return /[\u0900-\u097F]/.test(s) || /\b(kya|hai|hain|ka|ki|ke|ko|kaise|kaisa|kaun|kitn[aeiy]+|bata(o|iye|na)?|btao|dikha(o|iye)?|mera|mere|meri|aaj|kal|mein|mujhe|chahiye|kiska|sabse|namaste|namaskar|suprabhat|shukriya|dhanyawad|dhanyavaad|pichh?l[ea]|mahin[ea]|haft[ea]|nahi|baaki|baki|kar|karo|aur|alvida|bhai|haan|theek|thik|achh?a|badhiya|kisne|madad|sujhav|chhutti)\b/i.test(s) ? 'hi' : 'en';
}

/* ================= SMALL HELPERS ================= */
function bsmParts_(d) {
  var o = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: BSM_CFG.TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d || now()).forEach(function (p) { o[p.type] = p.value; });
  return o;
}
function bsmToday_() { var p = bsmParts_(); return p.year + '-' + p.month + '-' + p.day; }
function bsmClock_(p) { var h = Number(p.hour); return bsm2_(h % 12 || 12) + ':' + p.minute + (h < 12 ? ' AM' : ' PM'); }
function bsmFresh_() { return builtAt ? bsmFmt_(bsmIso_(new Date(builtAt))) + ', ' + bsmClock_(bsmParts_(new Date(builtAt))) : '-'; }
function bsmNow_() {
  var t = bsmToday_(), d = new Date(t + 'T00:00:00Z'), th = new Date(d); th.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));   // ISO week
  return { today: new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(d) + ', ' + new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(d),
    time: bsmClock_(bsmParts_()), week: Math.ceil(((th - Date.UTC(th.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7) };
}
function bsm2_(n) { return ('0' + Number(n)).slice(-2); }
function bsmAdd_(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function bsmMonth_(y, m) { return [new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10), new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)]; }
function bsmDays_(p) { return Math.round((new Date(p.to) - new Date(p.from)) / 864e5) + 1; }
function bsmFmt_(iso) { return iso.slice(8) + ' ' + BSM_MON_[Number(iso.slice(5, 7)) - 1] + ' ' + iso.slice(0, 4); }
/** Accepts a Date, 'yyyy-mm-dd...' or 'dd/mm/yyyy'. */
function bsmIso_(v) {
  if (v instanceof Date) { if (isNaN(v)) return ''; var p = bsmParts_(v); return p.year + '-' + p.month + '-' + p.day; }
  var t = String(v || ''), m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + bsm2_(m[2]) + '-' + bsm2_(m[1]);
  if (/^\d{4}-\d{2}-\d{2}T.*Z$/.test(t)) return bsmIso_(new Date(t));   // timestamp from JSON, convert to India date
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : '';
}
function bsmNum_(x) { var r = Math.round(x * 100) / 100; return String(r === 0 ? 0 : r); }
function bsmInt_(x) { return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function bsmNice_(n) { return String(n).replace(/_\d+$/, '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|\s)\w/g, function (x) { return x.toUpperCase(); }); }
function bsmMix_(a, b) { var o = {}; [a, b].forEach(function (s) { for (var k in s || {}) o[k] = s[k]; }); return o; }

module.exports = { createAssistant, answers: BANK };
