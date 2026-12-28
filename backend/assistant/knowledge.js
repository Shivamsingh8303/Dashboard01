// How scoring, the Scoring Master sheet and the FMS sheets work.
// Checked against the real sheet formulas on 28 Dec 2026. If a sheet's structure changes, change it here too
// (and in .claude/skills/bsm-scoring-fms/SKILL.md).
export const GUIDE = {
  scoring_formula: {
    about: "How a person's or department's score is calculated",
    en: `Score = ((on time + late ÷ 2) ÷ planned − 1) × 100. The best score is 0 and the lowest is -100.
- On time: completed on or before the planned date. Full credit.
- Late: completed after the planned date. Half credit.
- Pending: no completion date yet. No credit.
Example: 100 planned, 70 on time, 20 late, 10 pending = ((70 + 10) ÷ 100 − 1) × 100 = -20.
For a longer period or a department, the activities are added up first and the formula is applied once. Days with nothing planned do not change it.
The "Average Score" card is different: it is the simple average of all daily row scores.`,
    hing: `Score = ((on time + late ÷ 2) ÷ planned − 1) × 100. Sabse achha score 0 hai aur sabse kam -100.
- On time: planned date par ya usse pehle pura hua. Poora credit.
- Late: planned date ke baad pura hua. Aadha credit.
- Pending: abhi tak pura nahi hua. Koi credit nahi.
Example: 100 planned, 70 on time, 20 late, 10 pending = ((70 + 10) ÷ 100 − 1) × 100 = -20.
Lambe period ya department ke liye pehle saari activities jodi jaati hain, phir formula ek baar lagta hai. Jis din kuch planned nahi, us din ka asar nahi padta.
"Average Score" card alag hai: woh roz ke row scores ka seedha average hai.`,
  },
  master_sheet: {
    about: "How data reaches the Scoring Master sheet and this dashboard",
    en: `Data reaches the Scoring Master sheet in 5 steps:
1. Work is recorded in an FMS or checklist, with a planned and an actual date for each step.
2. Each person has their own sheet. Its "DataJobs" tab lists which FMS columns to copy, and they land in the "Feeder Sheet" tab.
3. The "Performance-Daily" tab counts planned, done, late, on time and pending for each day, for each FMS and in total.
4. The "Auto Data Importer-MIS Scoring" files copy those daily totals into the "DATA" tab of the Scoring Master sheet, one row per person per day. The "EMPLOYEE LIST" tab decides who is Active.
5. This dashboard copies the Active rows from "DATA" during a sync. The assistant answers from that copy, so an entry made after the last sync is not included yet.`,
    hing: `Scoring Master sheet me data 5 steps me aata hai:
1. Kaam FMS ya checklist me likha jaata hai, har step ki planned aur actual date ke saath.
2. Har employee ki apni sheet hai. Uske "DataJobs" tab me likha hai ki kis FMS ke kaunse columns copy karne hain. Woh data "Feeder Sheet" tab me aata hai.
3. "Performance-Daily" tab har din ka planned, done, late, on time aur pending ginta hai, har FMS ka alag aur total bhi.
4. "Auto Data Importer-MIS Scoring" files yeh daily total Scoring Master sheet ke "DATA" tab me copy karti hain, har employee ki har din ek row. Kaun Active hai, yeh "EMPLOYEE LIST" tab se tay hota hai.
5. Dashboard sync ke time "DATA" se Active rows copy karta hai. Assistant usi copy se jawab deta hai, isliye last sync ke baad ki entry abhi shamil nahi hoti.`,
  },
  fms_structure: {
    about: "What an FMS is, how its sheet is laid out and how it works",
    en: `An FMS (Flow Management System) follows one piece of work through fixed steps. Each row is one item, such as a payment or a request.
The top rows of the sheet say What is done, Who does it, How, and When (the time allowed for each step).
Each step has these columns: Planned, Actual, Status, Time Delay and usually Remarks.
- Planned is filled by formula, usually from the previous step's date plus the time allowed.
- When the person selects a Status, Actual is filled with that date.
- Time Delay = Actual − Planned. If the step is still open, it counts up to today.
- "Not Required" steps are not counted in scoring.
The "Data Feeder" tab collects Planned and Actual from all steps and calculates that FMS's own score.`,
    hing: `FMS (Flow Management System) ek kaam ko tay steps me track karta hai. Har row ek item hai, jaise ek payment ya ek request.
Sheet ki upar ki rows batati hain: What (kya karna hai), Who (kaun karega), How (kaise) aur When (har step ka time).
Har step ke columns: Planned, Actual, Status, Time Delay aur aam taur par Remarks.
- Planned formula se aata hai, aam taur par pichhle step ki date + allowed time.
- Status select karte hi Actual me us din ki date aa jaati hai.
- Time Delay = Actual − Planned. Step khula hai to aaj tak ka delay ginta hai.
- "Not Required" step scoring me nahi ginte.
"Data Feeder" tab saare steps ke Planned aur Actual jodkar us FMS ka apna score nikalta hai.`,
  },
  system_scoring: {
    about: "How the score of a system (FMS or checklist) is calculated, and how it differs from a person's score",
    en: `A system's score uses the same formula as a person's: ((on time + late ÷ 2) ÷ planned − 1) × 100.
- It counts the work of everyone in that FMS or checklist. A person's score counts that person's work across all their systems.
- Each system's "Data Feeder" tab counts its own planned and done work, and "System Details" in System Creation FMS collects the results.
- The period is set by two date cells at the top of "System Details". Only that period is available for systems.
- "% Work not done" = done ÷ planned − 1. "% Work not done on time" = on time ÷ done − 1.
Some systems are marked "No need" and are not scored.`,
    hing: `System ka score bhi usi formula se banta hai: ((on time + late ÷ 2) ÷ planned − 1) × 100.
- Isme us FMS ya checklist ke sabhi logon ka kaam ginta hai. Employee ke score me us employee ka saare systems ka kaam ginta hai.
- Har system ka "Data Feeder" tab apna planned aur done kaam ginta hai, aur System Creation FMS ka "System Details" tab sabka result ek jagah laata hai.
- Period "System Details" ke upar ki do date cells se tay hota hai. Systems ke liye sirf wahi period milta hai.
- "% Work not done" = done ÷ planned − 1. "% Work not done on time" = on time ÷ done − 1.
Kuch systems par "No need" likha hai, unki scoring nahi hoti.`,
  },
  system_steps: {
    about: "The stages a new system goes through and what each status means",
    en: `A new system moves through these steps in System Creation FMS: Creation, Approval (department HOD), Alignment, Roll out, Rules & regulation, Scoring, Training video.
Status meanings:
- Planned: decided, not started.
- Creation Stage: being built.
- Alignment Stage: built, and being aligned with its doers and scoring.
- Roll out: running.
- HOLD: stopped for now.
- Closed: no longer used.`,
    hing: `Naya system "System Creation FMS" me in steps se guzarta hai: Creation, Approval (department HOD), Alignment, Roll out, Rules & regulation, Scoring, Training video.
Status ka matlab:
- Planned: tay hua hai, shuru nahi hua.
- Creation Stage: ban raha hai.
- Alignment Stage: ban gaya hai, doers aur scoring ke saath set ho raha hai.
- Roll out: chal raha hai.
- HOLD: abhi ruka hua hai.
- Closed: ab use nahi hota.`,
  },
  employee_sheet: {
    about: "The tabs inside each employee's own scoring sheet",
    en: `Each employee's scoring sheet has these main tabs:
- MIS Summary Sheet: planned, done and score for the current period, for each FMS or task.
- Performance-Daily: one row per day. The first columns are the total, then there is a block for each FMS or checklist. This total goes to the Scoring Master sheet.
- Feeder Sheet: the Planned and Actual dates copied from each FMS.
- DataJobs: which FMS, tab, columns and filter to copy, with the last run time and any error.
If a score looks wrong, first check the last run time and errors in DataJobs.`,
    hing: `Har employee ki scoring sheet me yeh main tabs hote hain:
- MIS Summary Sheet: current period ka planned, done aur score, har FMS ya task ka.
- Performance-Daily: har din ki ek row. Pehle columns me total, phir har FMS ya checklist ka alag block. Yahi total Scoring Master sheet me jaata hai.
- Feeder Sheet: har FMS se copy hui Planned aur Actual dates.
- DataJobs: kis FMS ka kaunsa tab, column aur filter copy karna hai, last run time aur error ke saath.
Score galat lage to pehle DataJobs me last run time aur error dekhiye.`,
  },
};

const set = (s) => new Set(s.split(" "));
const COMMON = set("a an the is are was do does did how what which where why to of in from for and or i we me us our this that it its please tell explain show about work works working get gets reach reaches come comes going " +
  "ka ki ke ko me mein se hai hain ho hota hoti hote kya kaise kese kaisa kahan kaha kab aur ye yeh wo woh hum humara hamara hamare apna apne mujhe batao bataiye samjhao samjha samjhaiye bata do karta karte karti kaam banta banti bante aata aati aate ata ati nikalta nikalte nikalti nikale jata jaata jati jaati raha rahi rahe matlab meaning poora pura full detail details structure flow process method tarika");
// First match wins. `need` must match, and every word must be in COMMON or in the topic's own words.
const TOPICS = [
  ["employee_sheet", /feeder|performance.?daily|data ?jobs?|mis summary|(employee|doer|person)s? (ki |ke |ka )?(scoring |score )?sheet/, set("feeder sheet sheets performance daily data datajobs datajob jobs job mis summary employee employees doer doers person persons scoring score tab tabs column columns")],
  ["master_sheet", /master (scoring |score |data )?sheet|scoring master|(scoring|dashboard|score)( sheet)?( ka| me| mein| ke)?.*data.*(kaise|kahan|kaha|how|where|flow|import)|data importer|data flow/, set("master scoring score sheet sheets data dashboard importer import imported auto mis tab tabs update updated")],
  ["system_steps", /(system|fms).*(steps?|stages?)|(steps?|stages?).*(system|fms)|(new|naya|naye) (system|fms).*(ban|creat|kaise)|status.*(matlab|meaning)/, set("system systems fms step steps stage stages status creation create created new naya naye banana roll out rollout alignment hold closed bana")],
  ["system_scoring", /(system|fms|checklist)s? (ka |ki |ke )?(scor\w*|ranking).*(kaise|kese|how|formula|calculat|nikal|ban)|(how|formula|calculat).*(system|fms|checklist)s? scor|scor\w* (formula )?(of|for) (a |an |the )?(system|fms|checklist)/, set("system systems fms checklist checklists score scores scored scoring ranking formula calculate calculated calculation")],
  ["scoring_formula", /scor\w*.*(kaise|kese|how|formula|calculat|nikal|banta|banti|matlab|meaning)|(how|formula|kaise|calculat|matlab).*scor|^(what is |what's )?(the )?(score|scoring)( kya (hai|hota hai|hoti hai))?$|^formula$/, set("score scores scored scoring formula calculate calculated calculation system rule rules person employee department minus negative")],
  ["fms_structure", /\bfms\b/, set("fms sheet sheets system flow management")],
];

// A question about how things work, with no other word in it -> topic name, else null.
export function guideTopic(question) {
  const q = question.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'\s]+/gu, " ").replace(/\s+/g, " ").trim();
  const words = q.split(" ");
  if (words.length > 16) return null;
  for (const [topic, need, own] of TOPICS) {
    if (!need.test(q) || !words.every((w) => COMMON.has(w) || own.has(w))) continue;
    if (topic === "fms_structure" && !/kya (hai|hota|hoti)|what|kaise|kese|how|structure|matlab|meaning|explain|samjha|kaam kart/.test(q)) continue;
    return topic;
  }
  return null;
}
