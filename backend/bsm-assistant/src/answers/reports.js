/** BSM Assistant - REPORTS, SUMMARY, TASKS, FEEDBACK, HELP and OTHER answers. */
module.exports = {
/* ---------- lists ---------- */
top: { en: `🏆 Top {n} for {period}. {top1} leads with {top1score}.
Here are the best {n} scores for {period}. {top1} is first at {top1score}.
{top1} is at the top in {period} ({top1score}). Full list below.
Closest to 0 in {period}: {top1}, {top1score}. The other names are in the table.
Leaders for {period}: {n} names, with {top1} in first place.
Well done to these {n}! {top1} has the best score of {period}.`,
hi: `🏆 {period} ke top {n}. Sabse aage {top1}, score {top1score}.
{period} mein sabse achhe {n} score yeh rahe. Pehle number par {top1}.
{top1} sabse upar hain, {top1score} ({period}). Poori list neeche.
Zero ke sabse kareeb: {top1}, {top1score}. Baaki naam table mein.
{period} ke leaders: {n} naam, number 1 {top1}.
In {n} logon ko badhai! {period} ka best score {top1} ka hai.` },
bottom: { en: `These {n} need the most attention in {period}. Lowest is {top1} at {top1score}.
Lowest {n} scores for {period}. Check for leave or missing updates before drawing conclusions.
{top1} has the lowest score in {period}, {top1score}. The full list is below.
Here are the {n} scores furthest from 0 in {period}.
{n} people to support first in {period}, starting with {top1}.
Bottom {n} for {period}. The Pending column usually explains why.`,
hi: `{period} mein in {n} par dhyan chahiye. Sabse neeche {top1}, {top1score}.
{period} ke sabse kam {n} score. Faisla lene se pehle chhutti aur update zarur check kijiye.
Sabse kam score {top1} ka hai, {top1score} ({period}). Poori list neeche.
Zero se sabse door yeh {n} naam hain, {period}.
{period} mein pehle in {n} logon ki madad kijiye, shuruaat {top1} se.
Neeche ke {n} score, {period}. Pending column mein wajah dikh jayegi.` },
dept_list: { en: `Department-wise scores for {period}. {top1} is first at {top1score}.
Here are all {n} departments for {period}, best first.
{top1} leads the departments in {period}. {low1} is last at {low1score}.
{period} by department: from {top1} ({top1score}) to {low1} ({low1score}).
Department ranking for {period} is below. Closer to 0 is better.
{n} departments had planned work in {period}. See how each one did.`,
hi: `{period} ka department-wise score. Pehle number par {top1}, {top1score}.
Sabhi {n} departments, {period}. Sabse achha sabse upar.
{period} mein {top1} aage hai aur {low1} sabse neeche, {low1score}.
Department ranking {period}: {top1} ({top1score}) se {low1} ({low1score}) tak.
Neeche department ranking hai. Zero ke paas matlab behtar.
{period} mein {n} departments ka plan tha. Sabka hisaab table mein.` },
best_dept: { en: `{top1} is the best department for {period}, at {top1score}.
The top department in {period} is {top1}. Score {top1score}.
{top1} is closest to 0 in {period} ({top1score}). Small departments can swing more, so check planned work too.
Best department: {top1}. Lowest: {low1}. Period: {period}.`,
hi: `{period} ka best department {top1} hai, {top1score}.
{top1} sabse aage hai, score {top1score} ({period}).
Zero ke sabse paas {top1} hai. Chhote department ka score jaldi badalta hai, planned bhi dekhiye.
Sabse achha: {top1}. Sabse neeche: {low1}. ({period})` },
/* ---------- company summary by level ---------- */
sum_good: { en: `{light} The company is at {score} for {period}. {done} of {planned} activities are done.
Good picture for {period}: {pct} complete and a company score of {score}.
{period} summary: planned {planned}, done {done}, late {late}, pending {pending}. Score {score}.
We are in the green for {period} at {score}. {top1} leads and {low1} needs support.
{period} is going well. {otpct} of all planned work was on time.`,
hi: `{light} Company ka {period} ka score {score} hai. {planned} mein se {done} kaam done.
{period} achha chal raha hai: {pct} complete, score {score}.
{period} ka hisaab: planned {planned}, done {done}, late {late}, pending {pending}. Score {score}.
Hum green mein hain, {score}. {top1} sabse aage, {low1} ko madad chahiye ({period}).
{period} mein {otpct} kaam time par hua. Badhiya!` },
sum_mid: { en: `{light} The company is at {score} for {period}. Completion is {pct}, but {late} items were late.
{period} summary: {done} of {planned} done, {pending} pending, {late} late. Score {score}.
An average period so far: {score} for {period}. Late work is costing {losslate} points.
{period}: work is getting done ({pct}), but only {otpct} on time. Score {score}.
Company score {score} for {period}. Best is {top1}, and {low1} needs the most help.`,
hi: `{light} Company ka score {score} hai, {period}. Completion {pct}, par {late} kaam late hue.
{period} summary: {planned} mein se {done} done, {pending} pending, {late} late. Score {score}.
{period} average raha: {score}. Late kaam se {losslate} point ja rahe hain.
Kaam ho raha hai ({pct}), par time par sirf {otpct}. Score {score} ({period}).
Company score {score}, {period}. Sabse aage {top1}, sabse zyada madad {low1} ko chahiye.` },
sum_low: { en: `{light} The company score for {period} is {score}. {pending} activities are pending.
{period} needs attention: {pct} complete and {late} late. Score {score}.
{period} summary: planned {planned}, done {done}, pending {pending}. Score {score}.
Score {score} for {period}. If the day isn't over, many of these may just be waiting for an update.
Pending work is costing {losspend} points in {period}. Start with {low1}.`,
hi: `{light} Company ka {period} ka score {score} hai. {pending} kaam pending hain.
{period} par dhyan chahiye: {pct} complete, {late} late. Score {score}.
{period} ka hisaab: planned {planned}, done {done}, pending {pending}. Score {score}.
Score {score} ({period}). Din khatam nahi hua to kai entry update honi baaki ho sakti hain.
Pending se {losspend} point ja rahe hain, {period}. Shuruaat {low1} se kijiye.` },
/* ---------- pending / late / on time ---------- */
pending_person: { en: `{who} has {pending} pending out of {planned} for {period}.
Pending for {who} in {period}: {pending}. That costs {losspend} points.
{who} ({dept}) still has {pending} activities open in {period}.
{pending} items are waiting with {who} for {period}. {done} are already done.
{who}: {done} done, {pending} left, {period}.
If {who} clears all {pending} pending items, the score moves from {score} to about {ifcleared}.`,
hi: `{who} ke {period} mein {planned} mein se {pending} pending hain.
{who} ka pending: {pending} ({period}). Isse {losspend} point kat rahe hain.
{who} ({dept}) ke {pending} kaam abhi baaki hain, {period}.
{period}: {who} ke {done} ho gaye, {pending} baaki.
{who} ke paas {pending} kaam ruke hain, {period}.
{who} yeh {pending} pending nipta lein to score {score} se lagbhag {ifcleared} ho jayega.` },
pending_zero: { en: `✅ Nothing pending for {who} in {period}. All {planned} are done.
{who} has a clear pending list for {period}.
Zero pending! {who} finished all planned work of {period}.
All closed for {who} in {period}. {late} of them were late.`,
hi: `✅ {who} ka {period} mein kuch bhi pending nahi. Sab {planned} done.
{who} ki pending list khaali hai, {period}.
Zero pending! {who} ne {period} ka saara kaam nipta diya.
{who} ka sab kaam ho gaya, {period}. Unme se {late} late the.` },
pending_list: { en: `{pending} activities are pending in {period}. The most are with {top1}.
Pending list for {period}, highest first. {top1} has {top1score}.
Total pending in {period}: {pending}. The top {n} names are below.
Start follow-up with {top1}: {top1score} pending in {period}.
{period} pending by person. These {n} names cover the biggest part.`,
hi: `{period} mein kul {pending} kaam pending hain. Sabse zyada {top1} ke paas.
{period} ki pending list, sabse zyada upar. {top1} ke {top1score}.
Kul pending {pending} ({period}). Top {n} naam neeche.
Follow-up {top1} se shuru kijiye: {top1score} pending, {period}.
Pending vyakti-wise, {period}. In {n} naamon mein sabse bada hissa hai.` },
late_person: { en: `{who} finished {late} activities late in {period}, out of {done} done.
Late work for {who} in {period}: {late}. It cost {losslate} points.
{who} ({dept}): {ontime} on time and {late} late in {period}.
{latepct} of the plan was late for {who} in {period}.
{late} late items for {who} in {period}. Check if the same tasks repeat each week.
{who} is doing the work, but {late} came after the planned time in {period}.`,
hi: `{who} ke {period} mein {late} kaam late hue, kul {done} done mein se.
{who} ka late kaam: {late} ({period}). {losslate} point kate.
{who} ({dept}): {ontime} time par, {late} late, {period}.
{period} mein {who} ka {latepct} plan late hua.
{who} ke {late} late hain, {period}. Dekhiye wahi task har hafte late to nahi hote.
{who} kaam kar rahe hain, par {late} planned time ke baad hue ({period}).` },
late_zero: { en: `👏 No late work for {who} in {period}.
{who} had zero late items in {period}. {ontime} were on time.
Nothing was late for {who} in {period}. Pending is {pending}.
On-time champion: {who}, 0 late in {period}.`,
hi: `👏 {who} ka {period} mein koi kaam late nahi hua.
{who}: 0 late, {ontime} on time ({period}).
{period} mein {who} ka kuch late nahi. Pending {pending} hai.
Time ke pakke {who}! {period} mein 0 late.` },
late_list: { en: `{late} activities were late in {period}. {top1} has the most, {top1score}.
Late work by person for {period}, highest first.
The late list for {period} is below. {top1} is first with {top1score}.
Late work cost the company {losslate} points in {period}.
{n} names with the most late work in {period}. Bigger workloads naturally show more here.`,
hi: `{period} mein {late} kaam late hue. Sabse zyada {top1}, {top1score}.
{period} ki late list, sabse zyada upar.
Late list neeche hai ({period}). Pehle {top1}, {top1score}.
Late kaam se company ke {losslate} point gaye, {period}.
{period} mein sabse zyada late wale {n} naam. Jiska kaam zyada, uska number bhi zyada ho sakta hai.` },
ontime_person: { en: `{who} did {ontime} of {planned} on time in {period}, which is {otpct}.
On-time rate for {who} in {period}: {otpct}.
{who}: {ontime} on time, {late} late, {pending} pending for {period}.
{otpct} of {who}'s plan was finished on time in {period}.`,
hi: `{who} ne {period} mein {planned} mein se {ontime} kaam time par kiye, yaani {otpct}.
{who} ka on-time rate {otpct} hai, {period}.
{who}: {ontime} on time, {late} late, {pending} pending ({period}).
{period} mein {who} ka {otpct} plan time par pura hua.` },
completion: { en: `{who} completed {pct} of planned work in {period}: {done} of {planned}.
Completion for {who} in {period} is {pct}.
{who}: {pct} complete for {period}, with {pending} left.
{done} done against {planned} planned. That is {pct} for {who} in {period}.
{who} is at {pct} completion in {period}, but completion doesn't show late work. {late} were late.`,
hi: `{who} ne {period} mein {pct} kaam pura kiya: {planned} mein se {done}.
{who} ka completion {pct} hai ({period}).
{who}: {pct} complete, {pending} baaki ({period}).
{planned} planned, {done} done. {who} ka {pct}, {period}.
{who} ka completion {pct} hai, par isme late nahi dikhta. {late} late the ({period}).` },
/* ---------- reports ---------- */
report_person: { en: `📋 Report for {who} ({dept}), {period}. Score {score}, rank {rank} of {total}.
Here is {who}'s report for {period}. {done} of {planned} done, {late} late, {pending} pending.
{who}, {period}: score {score}, completion {pct}, on time {otpct}. Day-wise details below.
Full report ready for {who}. The headline for {period} is {score}.
{period} report for {who}: pending cost {losspend} points and late cost {losslate}.`,
hi: `📋 {who} ({dept}) ki report, {period}. Score {score}, rank {rank}/{total}.
{who} ki {period} ki report: {planned} mein se {done} done, {late} late, {pending} pending.
{who}, {period}: score {score}, completion {pct}, on time {otpct}. Detail neeche.
{who} ki poori report taiyaar hai. {period} ka score {score}.
{period} report, {who}: pending se {losspend} aur late se {losslate} point gaye.` },
report_dept: { en: `📋 {who} department report for {period}. Score {score}, completion {pct}.
{who} in {period}: {done} of {planned} done, {late} late, {pending} pending. Person-wise table below.
Department report ready: {who}, {period}. Best in the team is {top1}.
{who} is ranked {rank} of {total} departments for {period}.
{who}, {period}: {top1} leads the team, and {low1} needs the most support.`,
hi: `📋 {who} department ki report, {period}. Score {score}, completion {pct}.
{who}, {period}: {planned} mein se {done} done, {late} late, {pending} pending. Table neeche.
{who} ki department report taiyaar hai ({period}). Team mein sabse aage {top1}.
{who} ki rank {rank}/{total} hai, {period}.
{who}, {period}: {top1} aage hain, {low1} ko sabse zyada madad chahiye.` },
report_daily: { en: `📅 Daily report for {period}: {done} of {planned} done, {pending} pending.
Day summary, {period}. Score {score}, late {late}.
{period} at a glance: {pct} complete. Most pending is with {low1}.
Daily report for {period} is ready. {top1} has the best score of the day.
{period}: {planned} planned across the company, {ontime} on time.`,
hi: `📅 {period} ki daily report: {planned} mein se {done} done, {pending} pending.
Din ka summary, {period}. Score {score}, late {late}.
{period} ek nazar mein: {pct} complete. Sabse neeche {low1}.
{period} ki report taiyaar hai. Din ka best score {top1} ka.
{period}: company mein {planned} planned, {ontime} on time.` },
report_weekly: { en: `🗓️ Weekly report, {period}. Company score {score}, completion {pct}.
Week summary for {period}: {done} of {planned} done, {late} late, {pending} pending.
Weekly review ({period}): {top1} is best, and {low1} should be discussed in the meeting.
Your weekly report is ready for {period}. Late work cost {losslate} points.
{period}: {otpct} of this week's plan was on time. Department table below.`,
hi: `🗓️ Hafte ki report, {period}. Company score {score}, completion {pct}.
Hafte ka summary {period}: {planned} mein se {done} done, {late} late, {pending} pending.
Weekly review ({period}): sabse aage {top1}, meeting mein {low1} par baat kijiye.
{period} ki weekly report taiyaar. Late kaam se {losslate} point gaye.
{period}: hafte ka {otpct} plan time par hua. Department table neeche.` },
report_monthly: { en: `📊 Monthly report for {period}. Score {score}, completion {pct}.
{period} in one line: {planned} planned, {done} done, {late} late, {pending} pending.
Month summary for {period}: {top1} is the best department and {low1} is the lowest.
Monthly report ready. In {period}, pending cost {losspend} points and late cost {losslate}.
{period}: company score {score}. Use the department table below for your review meeting.`,
hi: `📊 {period} ki monthly report. Score {score}, completion {pct}.
{period} ek line mein: {planned} planned, {done} done, {late} late, {pending} pending.
Mahine ka summary {period}: best department {top1}, sabse neeche {low1}.
Monthly report taiyaar. {period} mein pending se {losspend}, late se {losslate} point gaye.
{period}: company score {score}. Review meeting ke liye department table neeche hai.` },
emp_count: { en: `There are {n} active people in the scoring list.
{n} active employees are being scored right now.
Active headcount in scoring: {n}, across {depts} departments. This isn't the full company strength.
I can see {n} active names. People who left are not counted.`,
hi: `Scoring list mein abhi {n} active log hain.
Abhi {n} employees ka score ban raha hai.
Scoring mein active: {n}, {depts} departments mein. Yeh poori company ki ginti nahi hai.
{n} active naam hain. Jo chhod chuke hain unhe nahi gina.` },
dept_members: { en: `{who} has {n} active people in scoring: {names}.
Active team in {who}: {names}.
{n} names under {who}: {names}.
Here is the {who} team: {names}. Ask for any one of them to see the score.`,
hi: `{who} mein {n} active log hain: {names}.
{who} ki active team: {names}.
{who} ke {n} naam: {names}.
Yeh hai {who} team: {names}. Kisi ka bhi naam likhiye, score dikha dunga.` },
/* ---------- system correction / tasks ---------- */
task_summary: { en: `System request tracker: {open} open out of {total}. {done} are done.
{total} requests so far: {done} done, {open} open and {cancel} cancelled.
MIS has {open} open requests right now. {running} of them are marked running.
Good news: {done} of {total} system requests are closed.
Open system requests: {open}. The latest ones are in the table.
Task status: pending {pend}, running {running}, done {done}.`,
hi: `System request tracker: {total} mein se {open} open, {done} done.
Ab tak {total} request: {done} done, {open} open, {cancel} cancel.
MIS ke paas abhi {open} request open hain, {running} par kaam chal raha hai.
{total} mein se {done} system request band ho chuki hain.
Open request: {open}. Nayi wali table mein hain.
Request ka hisaab: pending {pend}, running {running}, done {done}.` },
task_found: { en: `{id} is {status}. System: {system}. Handled by {doer}.
Request {id} ({system}): status {status}, with {doer}.
Found it. {id} was raised on {raised}, and the status is {status}.
{id}: {system}. Current status {status}, planned for {plan}.
{doer} is handling {id}. Status: {status}.`,
hi: `{id} ka status {status} hai. System: {system}. {doer} dekh rahe hain.
Request {id} ({system}): {status}, {doer} ke paas.
Mil gaya. {id} {raised} ko aayi thi, status {status}.
{id}: {system}. Status {status}, plan {plan}.
{id} par {doer} kaam dekh rahe hain. Status: {status}.` },
task_notfound: { en: `I can't find request {id}. Request IDs look like R-125.
No request with ID {id}. Please check the number.
{id} isn't in the tracker. It may have been deleted or typed differently.`,
hi: `{id} request nahi mili. ID aisi hoti hai: R-125.
{id} naam ki koi request nahi hai. Number check kijiye.
Tracker mein {id} nahi hai. Delete hui ho ya number alag ho sakta hai.` },
task_open: { en: `{open} system requests are open. They are listed below, oldest first.
Open requests: {open}. Oldest is {oldest}.
Here is what MIS still has to finish: {open} requests.
{open} requests are waiting. {oldest} has waited the longest.
Pending work with MIS is {open}. Ask with an ID, like "R-125 status", for details.`,
hi: `{open} system request open hain. List neeche, sabse purani upar.
Open request: {open}. Sabse purani {oldest}.
MIS ko abhi {open} request puri karni hain.
{open} request baaki hain. {oldest} sabse zyada samay se hai.
MIS ke paas {open} pending. Detail ke liye ID likhiye, jaise "R-125 status".` },
task_none: { en: `✅ No open system requests. Everything is closed.
The MIS request list is clear right now.
Nothing pending in the system tracker. Nice!`,
hi: `✅ Koi system request open nahi hai. Sab band.
MIS ki request list abhi khaali hai.
System tracker mein kuch pending nahi. Badhiya!` },
new_request: { q: [/(new|naya|nayi|add|create|raise|make|bana|banwa).*(system|sheet|request|report|form|app|checklist)|system (correction|change)/i],
en: `To request a new system, fill in the system correction form with your department, system name and what you need.
Give MIS three things: what you do today, what goes wrong, and what you want to see.
Attach a photo or a sample sheet with your request. It saves a lot of back and forth.
Please mark the priority honestly. If everything is urgent, nothing is.
After you submit, you get a request ID such as R-125. Ask me for its status any time.
Small correction or new system? Say it clearly in the request, because the planning is different.`,
hi: `Naya system chahiye to system correction form bhariye: department, system ka naam aur zarurat.
MIS ko teen baatein bataiye: abhi kaise hota hai, dikkat kya hai, aur kya chahiye.
Request ke saath photo ya sample sheet lagaiye, kaam jaldi hoga.
Priority sach likhiye. Sab kuch urgent hoga to kuch bhi urgent nahi rahega.
Submit karne par ID milti hai, jaise R-125. Status mujhse kabhi bhi puchiye.
Chhota correction hai ya naya system, saaf likhiye. Dono ki planning alag hoti hai.` },
/* ---------- CRM ---------- */
crm_summary: { en: `CRM feedback for {period}: {total} calls scheduled. Most common status is {top1} ({top1score}).
{period} party calls: {total}. Status-wise count is below.
Party feedback, {period}: {positive} positive out of {total} calls.
In {period}, {noanswer} calls were not received. Those parties need another try.
CRM summary for {period} is ready. {total} calls, {issues} with an issue reported.
{issues} parties reported a quality, delivery, payment or rate issue in {period}.`,
hi: `CRM feedback {period}: {total} call schedule hui. Sabse zyada {top1} ({top1score}).
{period} ki party calls: {total}. Status-wise ginti neeche.
Party feedback {period}: {total} mein se {positive} positive.
{period} mein {noanswer} call receive nahi hui. Unhe dobara try kijiye.
CRM summary taiyaar, {period}. {total} calls, {issues} mein issue aaya.
{period} mein {issues} party ne quality, delivery, payment ya rate ka issue bataya.` },
crm_master: { en: `{who}: {total} feedback calls in {period}, {positive} positive and {issues} with an issue.
Party feedback for {who} in {period}. The most common status is {top1}.
{who}'s parties in {period}: {total} calls, {noanswer} not received.
Here is the status-wise count for {who}, {period}.`,
hi: `{who}: {period} mein {total} feedback call, {positive} positive, {issues} mein issue.
{who} ka party feedback, {period}. Sabse zyada status {top1}.
{who} ki parties, {period}: {total} call, {noanswer} receive nahi hui.
{who} ka status-wise count neeche hai, {period}.` },
crm_none: { en: `No feedback calls are recorded for {period}.
The CRM sheet has nothing for {period}. Try "last month feedback".
I found no party calls in {period}. New lists usually come on Monday.`,
hi: `{period} ki koi feedback call record nahi hai.
CRM sheet mein {period} ka kuch nahi mila. "Last month feedback" try kijiye.
{period} mein party call nahi mili. Nayi list aam taur par Monday ko aati hai.` },
crm_how: { q: [/(how|kaise|process|rule).*(feedback|crm)|(feedback|crm).*(process|rule|kaise (hota|kaam))/i],
en: `Every Monday, CRM gets the list of parties delivered in the previous week and calls them for feedback.
If a party reports an issue, it goes to the person responsible for quality, delivery, payment or rate.
Each feedback call should have its status, a remark and the recording attached.
For a fault, note the lot number, damaged metres and a photo. Then give the party the complaint number.`,
hi: `Har Monday CRM ko pichhle hafte ki delivered parties ki list milti hai aur unhe call hoti hai.
Party issue bataye to woh quality, delivery, payment ya rate ke zimmedar vyakti ko jata hai.
Har call mein status, remark aur recording lagana zaruri hai.
Fault ho to lot number, damage meter aur photo lijiye, phir party ko complaint number dijiye.` },
/* ---------- date and time ---------- */
date: { en: `Today is {today}.
It's {today}.
Today's date: {today}. Would you like today's report?
The date is {today}, week {week} of the year.`,
hi: `Aaj {today} hai.
Aaj ki tareekh: {today}.
Aaj {today} hai. Aaj ki report dikhaun?
Aaj {today}, saal ka hafta number {week}.` },
time: { en: `It's {time} now (IST), {today}.
The time is {time}.
Right now it is {time}. Today is {today}.
{time}, India time.`,
hi: `Abhi {time} baje hain, {today}.
Samay {time} hua hai.
Abhi {time} ho rahe hain (IST).
{time}, Bharat ka samay. Aaj {today}.` },
/* ---------- help and ideas ---------- */
help: { q: [/^(help|menu|madad|options?)$|what can (you|u) (do|answer)|kya kya (kar|bata|puch)|kaise use|how to use/i],
en: `Ask me for scores ("Kumkum last 7 days"), lists ("top 10 this month") or summaries ("QC last month").
Four things I do well: scores, pending lists, comparisons and system request status.
Add a time to your question: today, yesterday, last 7 days, last month, or a month such as October.
Compare two people like this: "Vinod vs Atul last month".
For a department, just write its name: "MIS score", "Production pending", "HR report".
For a request, send its ID: "R-125 status".
For parties, ask "feedback this month" or "Kunal master feedback".
No need for perfect spelling or grammar. A name plus a period is enough.`,
hi: `Aise puchiye: "Kumkum last 7 days", "is mahine top 10" ya "QC last month".
Main chaar kaam karta hoon: score, pending list, comparison aur system request status.
Sawal mein samay jodiye: aaj, kal, last 7 days, last month ya mahine ka naam.
Do logon ko compare karna ho to: "Vinod vs Atul last month".
Department ke liye bas naam likhiye: "MIS score", "Production pending", "HR report".
Request ka status chahiye to ID bhejiye: "R-125 status".
Party ke liye: "is mahine ka feedback" ya "Kunal master feedback".
Spelling ki chinta mat kijiye. Naam aur samay kaafi hai.` },
ideas: { q: [/\b(ideas?|suggest(ion)?s?|sujhav|recommend)\b/i],
en: `Idea: send each person their own score every Monday morning, privately.
Idea: praise the most improved person each month, not only the highest score.
Idea: review tasks that were late four weeks in a row. The planned time may be wrong.
Idea: hold a 10-minute pending meeting daily, with only the top five pending names.
Idea: mark approved leave in the sheet, so absence doesn't look like pending work.
Idea: show planned count beside every score. -10 on 500 tasks isn't the same as -10 on 5.
Idea: remove old checklist items every quarter.
Idea: name a backup person for each critical task.
Idea: track repeat complaints by master and marka, and discuss the top three every week.
Idea: call parties whose feedback call was missed at a different time of day.
Idea: ask each department for one task that could be automated this month.
Idea: compare departments with their own past before comparing them with each other.`,
hi: `Idea: har Monday subah sabko unka apna score private mein bhejiye.
Idea: mahine mein sabse zyada sudhaar karne wale ki bhi tareef kijiye, sirf top score ki nahi.
Idea: jo task chaar hafte lagataar late ho, uska planned time check kijiye.
Idea: roz 10 minute ki pending meeting, sirf top 5 naam ke saath.
Idea: approved chhutti sheet mein mark kijiye, taaki woh pending na lage.
Idea: score ke saath planned count bhi dikhaiye. 500 kaam par -10 aur 5 kaam par -10 alag baat hai.
Idea: har teen mahine mein purane checklist item hataiye.
Idea: har zaruri kaam ka ek backup vyakti tay kijiye.
Idea: complaint ko master aur marka se track kijiye, har hafte top 3 par baat kijiye.
Idea: jis party ne call nahi uthaya, use din ke alag samay par call kijiye.
Idea: har department se ek aisa kaam puchiye jo is mahine automate ho sake.
Idea: department ko pehle uske apne purane score se compare kijiye, dusron se baad mein.` },
meeting: { q: [/meeting|agenda/i],
en: `Suggested agenda: last week's score, top five pending, repeated late tasks, party issues, next steps.
Keep the review short: one number, one reason and one action per department.
Start the meeting with improvements, then move to pending work.
Before the meeting, ask me for "weekly report" and "pending list last 7 days".
End each point with a name and a date. Otherwise it returns next week.`,
hi: `Agenda: pichhle hafte ka score, top 5 pending, baar-baar late task, party issue, next step.
Review chhota rakhiye: har department ka ek number, ek wajah, ek action.
Meeting ki shuruaat sudhaar se kijiye, phir pending par aaiye.
Meeting se pehle mujhse "weekly report" aur "pending list last 7 days" maangiye.
Har point ke saath naam aur date likhiye, warna wahi baat agle hafte phir aayegi.` },
/* ---------- message drafts ---------- */
draft_pending: { en: `Draft: "Hello {who}, your pending count for {period} is {pending}. Please update them today, and tell me if anything is stuck."
Draft: "Hi {who}, a quick reminder about {pending} pending items ({period}). If they are done, please just update the sheet."
Draft: "{who}, could you share a plan for the {pending} pending activities of {period} by this evening?"
Draft: "Hello {who}, your completion for {period} is {pct}. Do you need any help to close the remaining {pending}?"
Draft: "Reminder for {who}: {pending} activities open, {period}. Please close or explain each one today."
Draft: "Hi {who}, let's clear the {pending} pending items of {period} together. When can we talk for 5 minutes?"`,
hi: `Draft: "Namaste {who}, {period} mein aapke {pending} kaam pending hain. Aaj update kar dijiye, kuch atka ho to bataiye."
Draft: "{who} ji, {pending} pending ka chhota reminder ({period}). Kaam ho gaya ho to bas sheet update kar dijiye."
Draft: "{who} ji, {period} ke {pending} pending ka plan aaj shaam tak bata dijiye."
Draft: "Namaste {who}, aapka completion {pct} hai ({period}). Baaki {pending} ke liye koi madad chahiye?"
Draft: "Reminder {who}: {pending} kaam open hain, {period}. Kripya aaj har ek ka status update kijiye."
Draft: "{who} ji, {period} ke {pending} pending saath mein nipta lete hain. 5 minute kab mil sakte hain?"` },
draft_praise: { en: `Draft: "Well done {who}! {ontime} activities on time in {period}. Thank you for your effort."
Draft: "Great work {who}. {pct} completion in {period}. Please keep it up."
Draft: "{who}, the team noticed your work in {period}. Thank you!"
Draft: "Thank you {who} for finishing {done} activities in {period}."
Draft: "Appreciation for {who}: score {score} in {period}. Your discipline helps the whole team."`,
hi: `Draft: "Shabaash {who}! {period} mein {ontime} kaam time par. Aapki mehnat ke liye dhanyawad."
Draft: "Bahut badhiya {who} ji. {period} mein {pct} completion. Aise hi jaari rakhiye."
Draft: "{who} ji, {period} mein aapka kaam sabne dekha. Shukriya!"
Draft: "{who} ji, {period} mein {done} kaam pure karne ke liye dhanyawad."
Draft: "{who} ko badhai: {period} ka score {score}. Aapke anushasan se poori team ko fayda hai."` },
leave_mail: { q: [/leave (mail|email|application|letter)|chhutti.*(mail|application|likh)/i],
en: `Draft: "Dear Sir, I request leave from [date] to [date] for [reason]. I will hand over my planned tasks to [name] before I go. Regards, [name]"
Draft: "Dear Sir, I need one day of leave on [date] due to [reason]. My pending work will be updated today. Thank you, [name]"
Draft: "Hello Sir, I am unwell and cannot come today. [Name] will handle my urgent work. I will update you by evening. [name]"
Draft: "Dear Sir, may I take a half day on [date] for [reason]? My planned activities will be finished before I leave. Regards, [name]"`,
hi: `Draft: "Sir, mujhe [date] se [date] tak [karan] ke liye chhutti chahiye. Mera planned kaam [naam] ko handover kar dunga. Dhanyawad, [naam]"
Draft: "Sir, [date] ko [karan] ki wajah se ek din ki chhutti chahiye. Pending kaam aaj hi update kar dunga. [naam]"
Draft: "Sir, tabiyat theek nahi hai, aaj nahi aa paunga. Zaruri kaam [naam] dekh lenge. Shaam tak update dunga. [naam]"
Draft: "Sir, [date] ko [karan] ke liye half day chahiye. Apna planned kaam nikalne se pehle pura kar dunga. [naam]"` },
/* ---------- data questions ---------- */
data_fresh: { q: [/(data|sheet|score|report).*(updat|refresh|fresh|latest|live)|last updated?|kab update/i],
en: `My data was last synced from the sheet at {fresh}.
Data as of {fresh}. Entries made after that will show at the next refresh.
Last sync: {fresh}. If you updated the sheet just now, it will show after the next sync.
I read a copy of the scoring sheet, last synced at {fresh}.
Scores of recent days can still change, because people update their work later. My copy is from {fresh}.`,
hi: `Mera data {fresh} par sheet se sync hua tha.
Data {fresh} tak ka hai. Uske baad ki entry agle refresh mein aayegi.
Last sync: {fresh}. Abhi sheet update ki hai to agle sync ke baad dikhega.
Main scoring sheet ki copy padhta hoon, jo {fresh} par sync hui thi.
Haal ke dinon ka score badal sakta hai, log baad mein update karte hain. Mera data {fresh} ka hai.` },
data_wrong: { q: [/(wrong|incorrect|galat|not match|mismatch).*(data|score|report|number)?|(score|data|report).*(galat|wrong|sahi nahi)/i],
en: `Thanks for telling me. Please send MIS the name, the date and what the correct value should be.
First check if the entry was updated after {fresh}, which is when my data was last refreshed.
Compare the Planned and Done numbers with the sheet first. That usually shows where the difference is.
If your work was done but shows pending, check that the actual date is filled in.
A wrong department or an old checklist can also cause this. MIS can correct it.
Please don't change formulas in the scoring sheet yourself. Raise a system correction request.`,
hi: `Batane ke liye shukriya. MIS ko naam, date aur sahi value bhej dijiye.
Pehle dekhiye entry {fresh} ke baad to update nahi hui. Mera data tab ka hai.
Planned aur Done ko sheet se milaiye, farak wahin dikh jayega.
Kaam ho gaya par pending dikh raha hai? Actual date bhari hai ya nahi, dekhiye.
Galat department ya purani checklist se bhi aisa hota hai. MIS theek kar dega.
Scoring sheet ka formula khud mat badaliye. System correction request daaliye.` },
export_file: { q: [/\b(export|download|pdf|excel|print)\b/i],
en: `Use the export or print option of the dashboard on the table I showed you.
Ask for the exact report first, for example "QC last month report". Then print or export it.
For Excel, copy the table and paste it into a sheet. The columns will stay separate.
For a PDF, open the report and choose Print, then Save as PDF.
If you need the same file every week, ask MIS to schedule it.`,
hi: `Jo table maine dikhaya, uske liye dashboard ka export ya print option use kijiye.
Pehle exact report maangiye, jaise "QC last month report", phir print ya export kijiye.
Excel ke liye table copy karke sheet mein paste kijiye, columns alag rahenge.
PDF chahiye to report khol kar Print, phir Save as PDF kijiye.
Har hafte wahi file chahiye to MIS se schedule karwa lijiye.` },
login: { q: [/\b(password|login|log in|otp|passcode)\b/i],
en: `I can't show or reset passwords. Please contact the MIS team.
Never share your password in this chat. MIS will help you with login.
For login trouble, tell MIS your name and which system you are opening.
Passwords are private, so I don't look them up for anyone.`,
hi: `Password main nahi bata sakta aur na reset kar sakta hoon. MIS team se miliye.
Password kabhi chat mein mat likhiye. Login ki madad MIS karega.
Login nahi ho raha? MIS ko apna naam aur system ka naam bataiye.
Password private hai, main kisi ka nahi dekhta.` },
private_info: { q: [/(mobile|phone|contact|whats ?app) (no|number)|number (do|dedo|de do|bhejo|chahiye)|salary|aadha?ar|\bpan (card|no|number)\b|bank (account|detail)/i],
en: `I don't share phone numbers, salary or ID details. Please ask HR.
That is personal information, so I can't show it here.
HR can help with that, if you are allowed to see it.
I only answer about work data such as scores and tasks, not personal details.
Sorry, personal details stay private, even for colleagues.`,
hi: `Phone number, salary ya ID ki jaankari main nahi deta. HR se puchiye.
Yeh personal jaankari hai, yahan nahi dikha sakta.
Iske liye HR se miliye, agar aapko dekhne ki anumati hai.
Main sirf kaam ka data batata hoon, jaise score aur task. Personal detail nahi.
Maaf kijiye, personal jaankari sabki private rehti hai.` },
stock: { q: [/\b(stock|inventory|store balance|saamaan|material available)\b/i],
en: `Stock isn't connected to me yet. Please check the C Store or M Store IMS sheet.
I can show the store team's score, but not item stock.
For live stock, ask the store or open the IMS sheet.
Stock questions need the IMS sheet. MIS can connect it to me if many people ask.
I don't want to guess a stock number. The IMS sheet has the correct one.`,
hi: `Stock abhi mujhse juda nahi hai. C Store ya M Store ki IMS sheet dekhiye.
Store team ka score bata sakta hoon, item ka stock nahi.
Live stock ke liye store se puchiye ya IMS sheet kholiye.
Stock ke liye IMS sheet chahiye. Zyada log puchenge to MIS ise jod sakta hai.
Stock ka number andaze se nahi bataunga. Sahi number IMS sheet mein hai.` },
prod_qty: { q: [/(production|printing|dyeing).*(meter|metre|mtr|quantity|kitna)|kitna (production|meter)|machine.*(run|chal|output)/i],
en: `I have the Production team's score, but not production metres.
For metres and machine output, please open the printing or production data sheet.
Production quantity isn't connected here yet. Ask me "Production score" for the team's performance.
Metres come from the production sheet, and that team can give you today's figure.
I'd rather not guess a quantity. Please take it from the production report.`,
hi: `Mere paas Production team ka score hai, meter ka data nahi.
Meter aur machine output ke liye printing ya production ki sheet dekhiye.
Production quantity abhi judi nahi hai. Team ka score chahiye to "Production score" likhiye.
Meter production sheet mein aata hai, aaj ka number wahi team degi.
Quantity andaze se nahi bataunga, production report se lijiye.` },
payment: { q: [/payment|outstanding|collection|udhaar|bakaya/i],
en: `Payment collection is tracked in its own sheet and isn't connected to me.
For party outstanding, please ask the accounts or collection team.
I can't see payment amounts. I can show the Account department's score.
Payment data is sensitive, so please take it from the authorised team.
Payment figures need checking against the books, so I leave them to accounts.`,
hi: `Payment collection ki alag sheet hai, mujhse judi nahi hai.
Party ka bakaya accounts ya collection team se puchiye.
Payment amount main nahi dekh sakta. Account department ka score bata sakta hoon.
Payment ka data sensitive hai, authorised team se hi lijiye.
Payment ka number books se milana padta hai, isliye accounts se hi puchiye.` },
complaint: { q: [/complain|shikayat|canteen/i],
en: `Please use the company Complaint & Suggestion form, so that it is recorded and followed up.
For food feedback, there is a separate Canteen Feedback form.
Write what happened, where and when. A photo helps.
I can't register complaints from chat. The form makes sure nobody forgets it.
If it is urgent or about safety, tell your department head right away and fill in the form later.`,
hi: `Company ka Complaint & Suggestion form bhariye, taaki record rahe aur follow-up ho.
Khane ke feedback ke liye alag Canteen Feedback form hai.
Kya hua, kahan aur kab hua, saaf likhiye. Photo ho to aur achha.
Chat se complaint register nahi hoti. Form bhariye taaki koi bhoole nahi.
Urgent ya safety ki baat ho to turant department head ko bataiye, form baad mein bhariye.` },
/* ---------- errors and limits ---------- */
error: { en: `Something went wrong while reading the data. Please try again in a minute.
I couldn't open the scoring data just now. If it happens again, tell MIS.
The sheet isn't responding at the moment. Your question is fine, the connection isn't.
Sorry, I couldn't finish that. Please send it once more.
Data isn't available right now, so I won't give you a number I can't confirm.
That request failed. Try a shorter period, such as last 7 days.`,
hi: `Data padhne mein dikkat aayi. Ek minute baad phir try kijiye.
Scoring data abhi nahi khula. Dobara ho to MIS ko bataiye.
Sheet abhi jawab nahi de rahi. Sawal sahi hai, connection mein dikkat hai.
Maaf kijiye, pura nahi ho paya. Ek baar phir bhejiye.
Data abhi nahi mil raha, isliye bina pakka kiye number nahi bataunga.
Request fail ho gayi. Chhota period try kijiye, jaise last 7 days.` },
slow: { q: [/\b(slow|hang|loading|atak|der lag)/i],
en: `Sorry for the wait. Large reports take longer, so a shorter period is faster.
If it stays slow, refresh the page once.
Many people may be using it together. Please try again shortly.
Still slow? Tell MIS what you asked and at what time.`,
hi: `Intezaar ke liye maaf kijiye. Badi report mein time lagta hai, chhota period jaldi aata hai.
Phir bhi slow ho to page ek baar refresh kijiye.
Shayad ek saath kai log use kar rahe hain. Thodi der mein try kijiye.
Ab bhi slow hai? MIS ko bataiye kya pucha tha aur kis time.` },
unclear: { en: `I didn't fully get that. Do you want a score, a report or a pending list?
Could you add a name and a period? For example, "Atul last month".
Not sure what you mean. Type "help" to see examples.
I want to get this right. Is your question about a person, a department or a task?
Can you say that in another way? A few words are enough.
I couldn't match that to any data. Try one question at a time.
Hmm, I missed that. Which department is it about?
Please give me one more detail, and I'll look again.
That is outside what I can look up. Scores, tasks and party feedback are my areas.`,
hi: `Poora samajh nahi aaya. Score chahiye, report ya pending list?
Naam aur samay jod dijiye, jaise "Atul last month".
Samajh nahi paya. "Help" likhiye, example dikha dunga.
Sahi jawab dena chahta hoon. Sawal vyakti, department ya task ke baare mein hai?
Ek baar dusre shabdon mein likhiye, do-chaar shabd kaafi hain.
Isse koi data match nahi hua. Ek baar mein ek sawal puchiye.
Yeh miss ho gaya. Kis department ki baat hai?
Thoda aur bataiye, main phir se dekhta hoon.
Yeh meri jaankari se bahar hai. Score, task aur party feedback main bata sakta hoon.` },
/* ---------- people skills ---------- */
motivate: { q: [/motivat|inspire|quote|himmat|josh|demotivat|thak gay/i],
en: `One finished task is better than five started ones.
A low score is information, not a judgement. Use it and move on.
Small updates every day beat one big update at month end.
Do the task you keep avoiding first. The rest of the day feels lighter.
Every lot, sheet and call you finish helps someone after you.
Yesterday's score is closed. Today's is still in your hands.
Ask for help early. It is always cheaper than being late.
Being on time is a habit, and habits are built one day at a time.
You don't have to be perfect today, just a little better than last week.
Good teams don't hide pending work. They show it and clear it.`,
hi: `Ek pura kiya hua kaam, paanch shuru kiye hue kaamon se behtar hai.
Kam score sirf jaankari hai, faisla nahi. Seekhiye aur aage badhiye.
Roz ka chhota update mahine ke aakhir ke bade update se achha hai.
Jo kaam taal rahe hain, pehle wahi kijiye. Baaki din halka lagega.
Aapka pura kiya har kaam kisi agle vyakti ki madad karta hai.
Kal ka score band ho gaya, aaj ka abhi aapke haath mein hai.
Madad jaldi maangiye. Late hone se hamesha sasta padta hai.
Time par kaam karna aadat hai, aur aadat roz thodi-thodi banti hai.
Aaj perfect hona zaruri nahi, bas pichhle hafte se thoda behtar.
Achhi team pending chhupati nahi, dikhati hai aur nipta deti hai.` },
praise_bot: { q: [/\b(good job|nice|great|awesome|superb|badhiya|mast|bahut achh?a|wah|well done)\b/i],
en: `Thank you! That made my day.
Glad it helped, {user}.
Thanks! Tell me what I could do better, too.
Happy to hear that. What's next?
Thank you! The MIS team deserves the credit.`,
hi: `Shukriya! Sun kar achha laga.
Khushi hui ki kaam aaya, {user}.
Dhanyawad! Kya behtar karun, yeh bhi bataiye.
Bahut shukriya! Aage kya dekhna hai?
Thank you ji! Iska credit MIS team ko jata hai.` },
// Company first, then the maker. One line each, so the answer is always the same.
who_made: { q: [/who.{0,12}\b(made|make|built|created?|developed|designed)\b.{0,12}\b(you|this|bsm|assistant|dashboard|bot|app|website)|who.{0,12}\b(your|the) (creator|maker|developer)|(made|built|created|developed) by who|kisne.{0,20}\b(bana\w*|develop\w*|design\w*)|(bana\w*|develop\w*) kisne|\b(tumhe|aapko|tumko)\b.{0,12}\bkaun bana|(aapka|tumhara|tera) (creator|developer|maker)/i],
en: `Bhaskar Silk Mills Private Limited is a textile processing mill in Tantithaiya, Surat, incorporated on 6 May 2004, doing fabric dyeing, printing and finishing as job work. I was made by Shivam Sengar.`,
hi: `Bhaskar Silk Mills Private Limited, Tantithaiya, Surat ki textile processing mill hai, jo 6 May 2004 ko register hui thi aur fabric dyeing, printing aur finishing ka job work karti hai. Mujhe Shivam Sengar ne banaya hai.` },
okay: { q: [/^(ok(ay)?|k|hmm+|achh?a|thik hai|theek hai|haan|yes|done|sure)[.! ]*$/i],
en: `Great. What would you like next?
Okay! Send me a name or a department when you're ready.
Got it. Want to see the pending list too?
Alright, I'm here if you need anything.
Noted. Shall I open today's summary?`,
hi: `Theek hai. Aage kya dekhna hai?
Okay ji! Naam ya department bhejiye.
Samajh gaya. Pending list bhi dekhni hai?
Theek hai, zarurat ho to yahin hoon.
Ji. Aaj ka summary khol dun?` },
rude: { q: [/\b(stupid|idiot|useless|bakwas|bekar|bewakoof|pagal)\b/i],
en: `Sorry that wasn't helpful. Tell me what you needed and I'll try again.
I understand the frustration. Which answer was wrong?
Let's fix it. Send the name and the period once more.
I may have misread your question. Please try it in simple words.`,
hi: `Maaf kijiye, jawab kaam ka nahi tha. Kya chahiye tha, phir se bataiye.
Gussa samajh sakta hoon. Kaunsa jawab galat tha?
Chaliye theek karte hain. Naam aur samay ek baar phir bhejiye.
Shayad main sawal galat samjha. Aasaan shabdon mein dobara likhiye.` },
/* ---------- added under data answers as a next step ---------- */
next: { en: `Next: ask "pending list" to see what is open.
Next: add "last month" to compare with the previous period.
Tip: write "vs" between two names to compare them.
Next: ask for the department score to see the bigger picture.
Tip: ask "score formula" to see how points are cut.
Next: say "draft reminder" with a name for a ready message.
Tip: "last 7 days" works with any name or department.
Next: ask for the "late list" to find repeated delays.`,
hi: `Aage: "pending list" likhiye, kya baaki hai dikh jayega.
Aage: "last month" jod kar pichhla period dekhiye.
Tip: do naam ke beech "vs" likhiye, comparison aa jayega.
Aage: department ka score maangiye, badi tasveer dikhegi.
Tip: "score formula" puchiye, point kaise kat-te hain samajh aayega.
Aage: naam ke saath "draft reminder" likhiye, message taiyaar milega.
Tip: "last 7 days" har naam aur department ke saath chalta hai.
Aage: "late list" dekhiye, baar-baar hone wali deri pakad mein aayegi.` }
};
