// What the Home page says, made from the same totals as Employee Performance (kpi.js), so the numbers always match.
const whole = (n) => Math.max(0, n || 0), number = (n) => n.toLocaleString("en-US");

// kpis: kpiTotals(rows); people: aggregateEmployees(rows); depts: the chosen departments; see: whose scores this person may see
export function homeNumbers({ kpis, people, depts = [], see = {} }) {
  const own = see.scope === "own", mill = !own && !depts.length && see.scope !== "department";
  const where = own ? "" : depts.length === 1 ? depts[0] : depts.length ? `${depts.length} departments` : see.scope === "department" ? see.dept : "All departments";
  const waiting = people.filter((p) => p.pending > 0).sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name));
  const pending = whole(kpis.pending), top = waiting[0], share = pending && top ? Math.min(100, Math.round((top.pending / pending) * 100)) : 0;
  const scored = people.filter((p) => p.planned > 0).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return {
    where, mill, own, pending, share, records: kpis.records, people: kpis.total,
    score: kpis.planned ? Number(kpis.avg) : null, // nothing planned: no score, not the best score
    completion: kpis.planned ? Math.min(100, whole(Number(kpis.completion))) : null,
    waiting: waiting.slice(0, 5), best: scored.slice(0, 3), top,
    farAhead: !!top && top.pending >= 2 * (waiting[1]?.pending || 0) && waiting.length > 1,
    faces: people.slice(0, 4).map((p) => p.name),
    sentence: sentence({ kpis, pending, top, own, where, many: depts.length !== 1 && see.scope !== "department", alone: people.length < 2 }),
  };
}
function sentence({ kpis, pending, top, own, where, many, alone }) {
  if (!kpis.records) return "There are no activities for this choice yet.";
  if (!pending) return "No pending work right now.";
  const jobs = `${number(pending)} ${pending === 1 ? "activity" : "activities"} pending`;
  if (own) return `You have ${jobs}.`;
  const start = `${where} ${many ? "have" : "has"} ${jobs}`;
  return !top || alone ? `${start}.` : `${start}, and ${number(Math.min(top.pending, pending))} of them ${top.pending === 1 ? "is" : "are"} with ${top.name}. Start there.`;
}
export const findPages = (pages, group, q) => { const find = q.trim().toLowerCase(); return pages.filter((p) => (group === "All" || p.group === group) && (!find || `${p.label} ${p.text} ${p.words || ""}`.toLowerCase().includes(find))); };
