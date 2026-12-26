/** BSM Assistant - SCORING answers. {placeholders} are filled with live sheet data by the engine. */
module.exports = {
formula: { q: [/(how|kaise).*(scor|calculat|count|ban ?ta|nikal)|scor\w* (formula|system|rule|matlab|kya hai|kya hota|kaise)|formula|minus kyu|why.*(minus|negative)|what is (the )?scor/i],
en: `Score = minus (work not done % + half of late %). Zero is the best score.
You start at 0. Each 1% of planned work left undone takes 1 point, and each 1% done late takes half a point.
Example: 100 planned, 90 done, 20 of them late. Not done costs 10 and late costs 10, so the score is -20.
Late work costs half as much as undone work. So finish it, even if it is late.
The score only looks at planned work. If nothing was planned, there is nothing to score.
The lowest normal score is -100, when no planned work was done. The best is 0.
Everything done but everything late gives -50. Everything done on time gives 0.
A minus score isn't a fine. It shows how much of the plan was missed or late.`,
hi: `Score = minus (jo kaam nahi hua uska % + late kaam ka aadha %). Zero sabse achha score hai.
Sab 0 se shuru karte hain. 1% kaam chhoota to 1 point, 1% kaam late hua to aadha point katta hai.
Example: 100 planned, 90 done, unme 20 late. 10 pending ke aur 10 late ke, score -20.
Late kaam ka nuksan aadha hai, chhode hue kaam ka poora. Isliye late sahi, par kaam pura kijiye.
Score sirf planned kaam par banta hai. Plan 0 hai to score bhi nahi banega.
Kuch bhi nahi kiya to -100, sab time par kiya to 0. Baaki sab iske beech.
Sab kaam hua lekin sab late hua to score -50 aata hai.
Minus score koi jurmana nahi hai. Yeh batata hai plan ka kitna hissa chhoota ya late hua.` },
lights: { q: [/(green|red|yellow|orange) (light|dot|colou?r)|colou?r.*(mean|matlab)|good score|achha score|kitna score (achha|sahi)/i],
en: `Closer to 0 is better. 🟢 is 0 to -25, 🟡 is -25 to -40, and 🔴 is below -40.
A good score is between 0 and -25. Above -10 is excellent.
🔴 doesn't mean poor work quality. It means many planned items were late or not done.
Compare your score with your own last month first. That is the fairest check.`,
hi: `0 ke jitna paas, utna achha. 🟢 0 se -25, 🟡 -25 se -40, 🔴 -40 se neeche.
Achha score 0 se -25 ke beech hai. -10 se upar matlab bahut badhiya.
🔴 ka matlab kaam kharab nahi, matlab planned kaam late hua ya chhoot gaya.
Apna score pehle apne hi pichhle mahine se compare kijiye.` },
s_perfect: { en: `{light} {who} has a perfect 0 for {period}: {done} of {planned} done, all on time.
{who} ({dept}) scored 0 for {period}. Nothing pending, nothing late.
Full marks! {who} completed all {planned} planned activities on time in {period}.
{who}: score 0, rank {rank} of {total}, for {period}. It can't get better than this.
{light} {period}: {who} had {planned} activities and finished every one on time.
A clean record for {who} in {period}. {planned} planned, {ontime} on time.`,
hi: `{light} {who} ka {period} ka score 0 hai: {planned} mein se {done} done, sab time par.
{who} ({dept}) ne {period} mein sab kaam time par kiya. Score poora 0!
Shabaash! {who} ke {planned} ke {planned} kaam on time hue, {period}.
{who}: score 0, rank {rank}/{total}. {period} mein isse behtar ho hi nahi sakta.
{period} mein {who} ka na kuch pending, na kuch late.
{light} Ekdum clean record: {who}, {planned} planned, {ontime} on time ({period}).` },
s_excellent: { en: `{light} {who} is at {score} for {period}, which is excellent. {done} of {planned} done, {late} late.
{who} ({dept}): {score} for {period}, rank {rank} of {total}. Very close to 0.
Strong result: {who} completed {pct} of planned work in {period}. Score {score}.
{who} scored {score} in {period}. Only {pending} pending and {late} late.
{light} {period}: {who} finished {ontime} of {planned} on time. Score {score}.
{who} is among the best at {score}, ranked {rank} of {total} for {period}.
Excellent work by {who}: {score}, with {pct} completion in {period}.`,
hi: `{light} {who} ka {period} ka score {score} hai, bahut badhiya! {planned} mein se {done} done, {late} late.
{who} ({dept}): {score}, rank {rank}/{total}, {period}. Zero ke bahut kareeb.
{who} ne {period} mein {pct} kaam pura kiya. Score {score}.
{period} mein {who} ka score {score}. Sirf {pending} pending aur {late} late.
{light} {who}: {planned} mein se {ontime} kaam on time, score {score} ({period}).
Top walon mein hain {who}: {score}, rank {rank}/{total}.
Zabardast! {who} ka score {score} aur completion {pct}, {period}.` },
s_good: { en: `{light} {who} scored {score} for {period}. {done} of {planned} done, {late} late, {pending} pending.
{who} ({dept}) is at {score}, rank {rank} of {total} for {period}. A good, steady result.
Good going: {who} completed {pct} in {period}. Late work cost {losslate} points.
{who}: {score} for {period}. Doing the {late} late items on time would move this much closer to 0.
{light} {period}: {who} did {ontime} of {planned} on time. Score {score}.
{who} is in the green at {score}. Pending cost {losspend} points and late cost {losslate}.
A solid {score} for {who} in {period}, with {pct} completion.`,
hi: `{light} {who} ka {period} ka score {score} hai. {planned} mein se {done} done, {late} late, {pending} pending.
{who} ({dept}): {score}, rank {rank}/{total}, {period}. Achha chal raha hai.
{who} ka completion {pct} hai ({period}). Late kaam se {losslate} point kate.
Score {score}, {period}. {who} ke {late} late kaam time par hote to score 0 ke aur paas hota.
{light} {period}: {who} ke {planned} mein se {ontime} on time. Score {score}.
{who} green mein hain, {score}. Pending se {losspend} aur late se {losslate} point gaye.
Theek-thaak se behtar: {who} ka {score}, completion {pct} ({period}).` },
s_average: { en: `{light} {who} scored {score} for {period}. {done} of {planned} done, but {late} were late.
{who} ({dept}) is at {score}, rank {rank} of {total} for {period}. There is room to improve.
{who}: {score} in {period}. Pending took {losspend} points and late work took {losslate}.
Average result for {who} in {period}: {score}. Completion is {pct}, on-time only {otpct}.
{light} {who} has {pending} pending and {late} late in {period}. Score {score}.
{period}: {who} finished {pct} of the plan. Timing is worth a look, with {late} late. Score {score}.
{who} is in the middle at {score}. A few more on-time days would bring back the green.`,
hi: `{light} {who} ka {period} ka score {score} hai. {planned} mein se {done} done, lekin {late} late hue.
{who} ({dept}): {score}, rank {rank}/{total}, {period}. Sudhaar ki gunjaish hai.
{who} ka score {score} ({period}). Pending se {losspend} aur late se {losslate} point kate.
{period} mein {who} ka average score {score}. Completion {pct}, on-time sirf {otpct}.
{light} {who} ke {pending} pending aur {late} late hain, {period}. Score {score}.
{who} ne {pct} kaam pura kiya, par {late} late hue. Score {score} ({period}).
{who} beech mein hain, {score}. Thode aur on-time din aur score green ho jayega.` },
s_weak: { en: `{light} {who} is at {score} for {period}. {pending} pending and {late} late out of {planned}.
{who} ({dept}) scored {score}, rank {rank} of {total} for {period}. This needs attention.
{who}: {score} in {period}. The biggest loss is easy to see: pending {losspend}, late {losslate}.
Score {score} for {who} in {period}. Only {otpct} of the plan was done on time.
{light} {who} completed {done} of {planned} in {period}, with {late} late. Score {score}.
{period} was difficult for {who}: {score}. Clearing the {pending} pending items first will help.
{who} is in the red at {score}. Please check if the {planned} planned items are realistic too.`,
hi: `{light} {who} ka {period} ka score {score} hai. {planned} mein se {pending} pending aur {late} late.
{who} ({dept}): {score}, rank {rank}/{total}, {period}. Is par dhyan dene ki zarurat hai.
{who} ka score {score} ({period}). Pending se {losspend}, late se {losslate} point gaye.
{period} mein {who} ka score {score}. Sirf {otpct} kaam time par hua.
{light} {who} ne {planned} mein se {done} kiye, {late} late. Score {score} ({period}).
{who} ke liye {period} mushkil raha: {score}. Pehle {pending} pending nipta lein.
{who} red mein hain, {score}. Yeh bhi dekh lijiye ki {planned} ka plan sahi hai ya nahi.` },
s_critical: { en: `{light} {who} is at {score} for {period}. {pending} of {planned} activities are still pending.
{who} ({dept}): {score}, rank {rank} of {total} for {period}. Please review this with the team soon.
{who} completed only {pct} in {period}. Score {score}.
Score {score} for {who} in {period}. First check if the work was done but not updated in the sheet.
{light} {period}: {who} has {pending} pending and {late} late. Leave or missing updates could be the reason.
{who} needs support: {score} for {period}, with {done} done out of {planned}.
A very low score for {who} ({score}). Pending work alone cost {losspend} points in {period}.`,
hi: `{light} {who} ka {period} ka score {score} hai. {planned} mein se {pending} kaam abhi pending hain.
{who} ({dept}): {score}, rank {rank}/{total}, {period}. Team ke saath jaldi review kijiye.
{who} ka sirf {pct} kaam pura hua hai ({period}). Score {score}.
{who} ka score {score}, {period}. Pehle dekhiye kahin kaam hua ho aur sheet update na hui ho.
{light} {who}: {pending} pending, {late} late ({period}). Chhutti ya update na hona bhi wajah ho sakti hai.
{who} ko madad ki zarurat hai: {score}, {planned} mein se {done} done ({period}).
{who} ka score bahut neeche hai ({score}). Sirf pending se {losspend} point kate, {period}.` },
no_activity: { en: `{who} had no planned activities in {period}, so there is no score to show.
No score for {who} in {period}. Planned work was 0, which can mean leave, a holiday or data not yet imported.
I found {who}, but nothing was planned in {period}. Try a longer period.
{period} is empty for {who}. Try a different month, for example "{who} October".
Nothing planned for {who} in {period}. That isn't the same as a perfect 0.`,
hi: `{who} ka {period} mein koi planned kaam nahi tha, isliye score nahi bana.
{period} mein {who} ka plan 0 hai. Chhutti, holiday ya data import baaki ho sakta hai.
{who} mil gaye, lekin {period} mein kuch planned nahi hai. Lamba period try kijiye.
{period} khaali hai. Doosra mahina try kijiye, jaise "{who} October".
{who} ka {period} mein plan hi nahi tha. Ise perfect 0 mat samajhiye.` },
no_data: { en: `No planned activities are recorded for the company in {period} yet.
{period} has no company data yet. It could be a holiday, or the import may still be running.
I can't build a summary for {period}, because nothing was planned. Try yesterday or last month.`,
hi: `{period} mein company ka koi planned kaam record nahi hai.
{period} ka data abhi nahi aaya. Holiday ho sakta hai ya import chal raha hoga.
{period} ka summary nahi ban sakta, plan 0 hai. "Kal ka report" try kijiye.` },
not_found: { en: `I couldn't find "{word}" in the active employee list. Please try the sheet name or employee code.
No active employee matches "{word}". Is there another spelling?
"{word}" isn't in the active scoring list. The person may have left or may not be scored yet.
I don't have a score under "{word}". Try the first name only, or the department.
Sorry, no match for "{word}". Send me the exact name from the scoring sheet.`,
hi: `"{word}" active list mein nahi mila. Sheet wala naam ya employee code likhiye.
Is naam se koi active employee nahi hai: "{word}". Spelling ek baar check kijiye.
"{word}" scoring list mein nahi hai. Ho sakta hai chhod chuke hon ya scoring shuru na hui ho.
"{word}" ka score nahi mila. Sirf pehla naam ya department likh kar dekhiye.
Maaf kijiye, "{word}" match nahi hua. Scoring sheet mein jo naam hai wahi bhejiye.` },
ambiguous: { en: `I found more than one match: {names}. Which one do you mean?
Several people match that name: {names}. Please send the full name or code.
Did you mean {names}? Pick one and I'll show the score.
That name is shared by {names}. Tell me which one.`,
hi: `Is naam se ek se zyada log hain: {names}. Kaunse wale?
{names}, inme se kiska score chahiye?
Naam match ho raha hai {names} se. Poora naam ya code likhiye.
Kripya ek chuniye: {names}.` },
compare: { en: `{winner} is ahead for {period}. {a}: {ascore}, {b}: {bscore}.
{a} {ascore} against {b} {bscore} in {period}. {winner} leads by {gap} points.
For {period}, {winner} is closer to 0. The gap is {gap} points.
{period} comparison: {a} completed {apct}, {b} completed {bpct}. {winner} has the better score.
{winner} did better in {period}, by {gap} points. The table shows where the difference came from.
On score, {winner} wins {period}. Do check the planned count too, because workloads differ.`,
hi: `{period} mein {winner} aage hain. {a}: {ascore}, {b}: {bscore}.
{a} {ascore} aur {b} {bscore} ({period}). {winner} {gap} point se aage.
{winner} zero ke zyada kareeb hain. Farak {gap} point ka hai, {period}.
Completion: {a} {apct}, {b} {bpct}. Score mein {winner} behtar ({period}).
{period} mein {winner} ka kaam behtar raha, {gap} point se. Table mein poora farak dekhiye.
Score mein {winner} jeete, lekin planned kaam bhi dekhiye. Dono ka load alag ho sakta hai.` },
compare_tie: { en: `It's a tie! {a} and {b} are both at {ascore} for {period}.
{a} and {b} have the same score in {period}: {ascore}.
No difference in score for {period}. Compare planned and late counts in the table instead.`,
hi: `Barabari! {a} aur {b} dono {ascore} par hain, {period}.
{period} mein {a} aur {b} ka score same hai: {ascore}.
Score mein koi farak nahi. Table mein planned aur late dekh kar compare kijiye.` },
trend_up: { en: `📈 {who} improved by {diff} points: {prev} in {prevp}, now {cur} in {curp}.
Good progress! {who} moved from {prev} to {cur}.
{who} is closer to 0 than before. {prevp}: {prev}, {curp}: {cur}.
The trend is up for {who}: {diff} points better than {prevp}.
{who} gained {diff} points. It's worth finding out what changed and keeping it.
Compared with {prevp}, {who} is doing better: {cur} against {prev}.`,
hi: `📈 {who} ka score {diff} point sudhra: {prevp} mein {prev}, {curp} mein {cur}.
Badhiya! {who} {prev} se {cur} par aa gaye.
{who} pehle se zero ke kareeb hain. {prevp}: {prev}, {curp}: {cur}.
Trend upar hai: {who} {prevp} se {diff} point behtar.
{who} ne {diff} point sudhaar kiya. Jo badla hai use jaari rakhiye.
{prevp} ke mukable {who} behtar hain: {cur}, pehle {prev}.` },
trend_down: { en: `📉 {who} slipped by {diff} points: {prev} in {prevp}, now {cur} in {curp}.
{who} went from {prev} to {cur}. Check the pending list first.
The trend is down for {who}: {diff} points lower than {prevp}.
{who} is further from 0 than in {prevp}. {curp} may still change if recent work isn't updated yet.
{curp} is weaker for {who}: {cur} against {prev}. Ask if workload or leave changed.
{who} lost {diff} points since {prevp}. Early action can still recover it.`,
hi: `📉 {who} ka score {diff} point gira: {prevp} mein {prev}, {curp} mein {cur}.
{who} {prev} se {cur} par aa gaye. Pehle pending list dekhiye.
Trend neeche hai: {who} {prevp} se {diff} point peeche.
{who} zero se door gaye hain. Taaza kaam update hona baaki ho to {curp} badal sakta hai.
{curp} mein {who} kamzor rahe: {cur}, pehle {prev}. Workload ya chhutti ki wajah puchiye.
{prevp} ke baad {who} ne {diff} point khoye. Abhi dhyan dein to sudhar jayega.` },
trend_same: { en: `{who} is steady: {prev} in {prevp} and {cur} in {curp}.
Almost no change for {who} between {prevp} and {curp}. Score {cur}.
{who} is holding the same level at {cur}.`,
hi: `{who} ka score lagbhag same hai: {prevp} mein {prev}, {curp} mein {cur}.
{prevp} aur {curp} mein {who} ka koi khaas farak nahi. Score {cur}.
{who} usi level par hain, {cur}.` },
improve: { q: [/(improve|increase|better|sudhar|badha|accha|achha).*(score|performance)|score.*(improve|sudhar|badha|kaise achha|(0|zero|green).*(kaise|how))|how.*(get|reach).*(0|zero|green)/i],
en: `Clear pending work first. Undone work costs twice as much as late work.
Update the sheet on the same day. Work that is done but not updated counts as pending.
Look at which tasks are late every week and ask for a more realistic time for them.
Start the day with the pending list, not with new work.
On leave tomorrow? Hand over your planned tasks today, so they don't stay open.
Pick your three most frequent late tasks and fix only those this week.
Set a fixed update time, for example before lunch and before leaving.
If a planned task no longer applies, ask MIS to remove it. Old tasks pull the score down.`,
hi: `Pehle pending khatam kijiye. Na kiya kaam late kaam se double nuksan karta hai.
Sheet usi din update kijiye. Kaam ho gaya par update nahi hua to woh pending hi ginta hai.
Dekhiye kaunsa kaam har hafte late hota hai, uska sahi time set karwaiye.
Din ki shuruaat pending list se kijiye, naye kaam se nahi.
Kal chhutti hai? Aaj hi apna planned kaam kisi ko handover kar dijiye.
Apne teen sabse zyada late hone wale kaam chuniye aur is hafte bas unhe theek kijiye.
Update ka time fix kijiye, jaise lunch se pehle aur ghar jaane se pehle.
Jo kaam ab lagu nahi hai use MIS se hatwaiye. Purane task score girate hain.` },
dept_score: { en: `{light} {who} department scored {score} for {period}, rank {rank} of {total} departments.
{who} department: {done} of {planned} done in {period}. Score {score}.
For {period}, {who} is at {score}. Pending {pending}, late {late}.
{who} completed {pct} of its plan in {period}. The table shows each person.
{light} {who}: {score} in {period}. Pending cost {losspend} points and late cost {losslate}.`,
hi: `{light} {who} department ka {period} ka score {score} hai, rank {rank}/{total}.
{who} department: {planned} mein se {done} done ({period}). Score {score}.
{period} mein {who} {score} par hai. Pending {pending}, late {late}.
{who} ne {pct} plan pura kiya, {period}. Table mein har vyakti ka score hai.
{light} {who}: {score} ({period}). Pending se {losspend}, late se {losslate} point gaye.` },
rank: { en: `{who} is ranked {rank} of {total} for {period}, with a score of {score}.
Rank {rank} out of {total}: that is {who} for {period}.
{period} position for {who}: {rank} of {total}. Score {score}.
{who} stands at number {rank} in {period}. Rank 1 means closest to 0.
With {score}, {who} takes place {rank} among {total} active people in {period}.`,
hi: `{who} ki rank {rank}/{total} hai, score {score} ({period}).
{period} mein {who} number {rank} par hain, kul {total} mein se.
{who}: rank {rank}, score {score}. Rank 1 matlab zero ke sabse paas.
{total} active logon mein {who} ka sthan {rank} hai, {period}.
{period} ki ranking: {who} {rank} number par, {score} ke saath.` }
};
