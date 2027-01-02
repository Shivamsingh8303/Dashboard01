// What the score pages work out from the totals of kpi.js. The score itself is never calculated here.
// The limits of the colours are thirds of the range that is in view, so the colours always spread.
let low = 33, high = 66;
export function setScoreRange(all) {
  const scores = (all || []).filter((s) => s != null);
  if (!scores.length) return;
  const min = Math.min(...scores), span = Math.max(...scores) - min || 1;
  low = min + span / 3; high = min + (span * 2) / 3;
}
export const scoreTone = (s) => (s == null ? "" : s >= high ? "good" : s >= low ? "warn" : "poor"); // no planned work: no score, no colour
export const scoreWord = (s) => ({ good: "Good", warn: "Fair", poor: "Low" })[scoreTone(s)] || "";

const share = (n, of) => (of ? Math.max(0, Math.min(100, (n / of) * 100)) : 0);
// The three parts of a bar. They always fill it exactly once, also when the sheet has more done than planned.
export function shares({ planned, onTime, late }) {
  const ontime = share(onTime, planned), lateShare = Math.min(100 - ontime, share(late, planned));
  return { ontime, late: lateShare, pending: Math.max(0, 100 - ontime - lateShare) };
}
export const lateShare = (r) => (r.planned ? (r.late / r.planned) * 100 : null);
// The quick filters above the employee table.
export const QUICK = [["all", "All"], ["pending", "Has pending work"], ["late", "Over 25% late"]];
export const quickTest = { all: () => true, pending: (r) => r.pending > 0, late: (r) => lateShare(r) > 25 };

// How a score is made: on-time work has full credit, late work half, pending work none.
export const credits = (r) => r.onTime + r.late / 2;
export const ifNothingLate = (r) => (r.planned ? ((r.onTime + r.late) / r.planned - 1) * 100 : null);
