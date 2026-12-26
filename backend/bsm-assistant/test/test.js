'use strict';
// Uses invented rows, so it runs without the company data.
const assert = require('assert');
const { createAssistant, answers } = require('../src');
const row = (name, dept, date, planned, done, late, active) => ({ name, dept, date, planned, done, late, ontime: done - late, active: active || 'Active' });
const rows = [
  row('ASHA_101', 'QC', '05/11/2026', 100, 90, 20), row('RAVI_102', 'QC', '2026-11-06', 10, 10, 0),
  row('MEENA_103', 'MIS', new Date('2026-12-25T00:00:00+05:30'), '1,000', 1000, 0), row('OLD_104', 'MIS', '05/11/2026', 10, 0, 0, 'Inactive')
];
const bot = createAssistant({
  getScoringRows: async () => rows,
  getTaskRows: async () => [{ id: 'R-7', raised: '01/12/2026', dept: 'QC', system: 'Checklist', doer: 'Meena', status: 'Pending' }],
  getFeedbackRows: async () => [{ date: '21/12/2026', master: 'KUNAL MASTER', status: 'Positive Feedback' }],
  now: () => new Date('2026-12-26T17:00:00+05:30'), config: { ADD_NEXT_TIP: false }
});
(async () => {
  const ask = q => bot.reply(q, { name: 'Test User' });
  const expect = async (q, intent) => { const r = await ask(q); assert.strictEqual(r && r.intent, intent, q); assert(!/\{\w+\}|undefined|NaN/.test(r ? r.text : ''), q); return r; };
  assert.strictEqual((await expect('Asha score november', 's_good')).table.rows[0][1], '-20');
  await expect('Ravi score november', 's_perfect');
  await expect('Meena kal ka score', 's_perfect');
  await expect('QC vs MIS', 'no_activity');
  await expect('top 5 last month', 'top');
  await expect('Old score', 'not_found');
  await expect('R-7 status', 'task_found');
  await expect('open requests', 'task_open');
  await expect('feedback this month', 'crm_summary');
  await expect('what is qc', 'qc');
  for (const q of ['give the some details of bhaskar silk mills', 'company profile', 'company ki jankari do', 'about us', 'bhaskar silk mills']) await expect(q, 'about');
  await expect('bhaskar silk mills address', 'location');
  await expect('QC details november', 'report_dept');
  await expect('good morning', 'morning');
  await expect('shukriya', 'thanks');
  assert.strictEqual(await ask('what is the capital of France'), null);
  let n = 0;
  for (const g of Object.values(answers)) for (const t of Object.values(g)) n += t.en.split('\n').length + t.hi.split('\n').length;
  assert(n > 1000); console.log('All tests passed. Answers: ' + n);
})().catch(e => { console.error(e); process.exit(1); });
