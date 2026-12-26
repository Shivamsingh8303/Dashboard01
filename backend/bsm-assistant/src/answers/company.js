/** BSM Assistant - COMPANY answers. Facts checked Dec 2026; edit here if something changes. */
module.exports = {
about: { q: [/about (the |our )?(company|bhaskar|bsm)|(company|bhaskar silk mills?|bsm) (kya|ke bare|ke baare|kaisi)|what (is|does) (bsm|bhaskar)|tell me about bhaskar/i,
  // "details of bhaskar silk mills", "company profile", "company ki jankari", "about us" - but not scores, address and so on
  /^(?!.*\b(scor\w*|reports?|summary|pending|baa?ki|late|perform\w*|rank\w*|top|bottom|address|location|kahan|services?|kab|contact|phone|number|email|dep(ar)?t(ment)?s?)\b)(?=.*\b(bhaskar|bsm|company|mills?)\b).*\b(details?|info|information|profile|intro(duction)?|overview|ja+nka+ri|parichay)\b/i,
  /^(about us|(the )?(bhaskar silk mills?|bhaskar|bsm)( pvt\.? ltd\.?)?)$/i],
en: `Bhaskar Silk Mills Private Limited is a textile processing mill in Surat. We do fabric dyeing and printing as job work.
We are a Surat-based dyeing and printing mill. Parties send us their fabric, and we process and return it finished.
Bhaskar Silk Mills turns plain fabric into dyed, printed and finished fabric for its parties.`,
hi: `Bhaskar Silk Mills Private Limited Surat ki textile processing mill hai. Hum fabric dyeing aur printing ka job work karte hain.
Hamari mill mein party ka kapda aata hai, dye ya print hota hai aur finish hokar wapas jata hai.
BSM ka kaam seedha hai: sada kapda andar, rangeen aur printed kapda bahar!` },
location: { q: [/\b(address|location|located|kahan (hai|par)|kaha hai (mill|company)|pata)\b.*|where is (the |our )?(mill|company|bhaskar|bsm)/i], need: /mill|company|bhaskar|bsm|address|factory/i,
en: `Our mill is at Plot No. 21, Block No. 296, Village Tantithaiya, Kadodara-Bardoli Road, Taluka Palsana, Surat, Gujarat 394327.
You'll find us in Tantithaiya village on the Kadodara-Bardoli Road, Palsana taluka, Surat 394327.`,
hi: `Mill ka pata: Plot No. 21, Block No. 296, Village Tantithaiya, Kadodara-Bardoli Road, Taluka Palsana, Surat 394327.
Hamari mill Kadodara-Bardoli Road par Tantithaiya gaon mein hai, Taluka Palsana, Surat.` },
since: { q: [/(when|kab).*(start|found|establish|shuru|bani|incorporat)|since when|kitn[ae] (saal|purani)|how old/i], need: /mill|company|bhaskar|bsm/i,
en: `Bhaskar Silk Mills Private Limited was incorporated on 6 May 2004.
The company has been registered since May 2004, so it is more than two decades old.`,
hi: `Bhaskar Silk Mills Private Limited 6 May 2004 ko register hui thi.
Company 2004 se hai, yaani do dashak se zyada ka safar.` },
services: { q: [/\b(services?|what do we do|kya kaam|kya kya kaam|which processes|facilities)\b/i], need: /mill|company|bhaskar|bsm|service|we do/i,
en: `Our main services are fabric dyeing, printing and finishing, done as job work.
We process fabric through pre-treatment, dyeing or printing, and finishing. Checking and dispatch follow.
Dyeing, printing and finishing: these three cover most of what the mill does.`,
hi: `Hamari main services: fabric dyeing, printing aur finishing, sab job work par.
Kapda pehle taiyaar hota hai, phir dye ya print, phir finishing, checking aur dispatch.
Teen bade kaam hain: rangai, chhapai aur finishing.` },
jobwork: { q: [/job ?work/i],
en: `Job work means the fabric belongs to the party. We only process it and charge for the processing.
In job work we don't sell cloth. We dye, print and finish the party's own cloth.`,
hi: `Job work matlab kapda party ka hota hai, hum sirf processing karte hain aur uska charge lete hain.
Job work mein hum kapda bechte nahi, party ke kapde par dyeing, printing aur finishing karte hain.` },
dyeing: { q: [/what is dyeing|dyeing (kya|process|kaise)|\brangai\b/i],
en: `Dyeing gives the whole fabric one colour. The shade is matched first, then the cloth is dyed, washed and dried.
Dyeing means colour goes into the full fabric. Good shade matching here saves re-processing later.`,
hi: `Dyeing mein pure kapde ko ek rang diya jata hai. Pehle shade match hota hai, phir dye, wash aur dry.
Dyeing yaani rangai. Shade sahi match ho to dobara process nahi karna padta.` },
printing: { q: [/what is printing|printing (kya|process|kaise)|\bchhapai\b/i],
en: `Printing puts a design on selected areas of the fabric, colour by colour, instead of dyeing all of it.
In printing, each colour of the design is applied in its place, then fixed and washed.`,
hi: `Printing mein design kapde ke chune hue hisson par chhapta hai, pure kapde par ek rang nahi lagta.
Printing mein design ka har rang apni jagah lagta hai, phir fix aur wash hota hai.` },
exposing: { q: [/what is exposing|exposing (kya|department|dept|mein kya)/i],
en: `Exposing prepares printing screens. The design is transferred on to a screen using light, usually one screen per colour.
The Exposing department makes the screens that printing needs, so a design cannot run until its screens are ready.`,
hi: `Exposing mein printing ke screen bante hain. Light se design screen par utarta hai, aam taur par har rang ka alag screen.
Exposing department screen taiyaar karta hai. Screen ready hoga tabhi printing chalegi.` },
finishing: { q: [/what is finishing|finishing (kya|process|kaise)/i],
en: `Finishing is the last process. It sets the width, feel and look of the fabric before checking.
After dyeing or printing, finishing gives the cloth its final touch, softness and stable width.`,
hi: `Finishing aakhri process hai. Isse kapde ki width, feel aur look set hoti hai.
Dyeing ya printing ke baad finishing se kapde ko final softness aur look milta hai.` },
pretreat: { q: [/bleach|pre.?treatment|scouring/i],
en: `Bleaching and pre-treatment clean the grey fabric, so that colour is absorbed evenly.
Pre-treatment removes oil, size and natural colour. Skipping it shows up later as patchy dyeing.`,
hi: `Bleaching aur pre-treatment se grey kapda saaf hota hai, taaki rang barabar chadhe.
Pre-treatment kapde se tel aur gandagi hatata hai. Yeh theek na ho to rang patchy aata hai.` },
greycloth: { q: [/gr[ea]y (fabric|cloth|kapda)|what is gr[ea]y/i],
en: `Grey fabric is raw cloth straight from the loom, before any bleaching, dyeing or printing.
Grey is unprocessed cloth. It is what the party sends to us.`,
hi: `Grey matlab loom se aaya kachcha kapda, jis par abhi koi process nahi hua.
Party jo bina process ka kapda bhejti hai, usi ko grey kehte hain.` },
export_: { q: [/^(do|does|kya|what|where|which)\b(?!.*(excel|pdf|score|report|file)).*\bexport|export (karte|karti|kahan)/i],
en: `Export is one of the departments in our scoring system, and the company also handles export packing records.
Yes, there is an Export department. For country or shipment details, please check with that team.`,
hi: `Haan, hamare yahan Export department hai. Desh ya shipment ki detail us team se puchiye.
Export hamari scoring mein alag department hai aur uske packing records bhi bante hain.` },
etp: { q: [/\betp\b|effluent|waste ?water|environment|pollution|paryavaran/i],
en: `The mill has an on-site effluent treatment plant (ETP) for treating waste water from processing.
ETP stands for effluent treatment plant. Water used in dyeing and printing is treated there.`,
hi: `Mill mein apna ETP (effluent treatment plant) hai, jahan process ka ganda paani treat hota hai.
ETP yaani effluent treatment plant. Dyeing aur printing ka paani yahan saaf kiya jata hai.` },
depts: { q: [/(which|list|how many|kitne|kaun ?se|all) .*departments?$|departments? (list|names|kitne|kaun)/i],
en: `Our scored departments include Production, QC, MIS, MDO, Maintenance, Admin, HR, Account, Market & Sales, Export, C Store and M Store.
Besides the main departments, each master (such as Avinash, Guddu, Kunal, Kalpesh, Manish and Bablu) has a separate score.`,
hi: `Scoring wale departments: Production, QC, MIS, MDO, Maintenance, Admin, HR, Account, Market & Sales, Export, C Store, M Store aur kuch aur.
Main departments ke alawa har master (Avinash, Guddu, Kunal, Kalpesh, Manish, Bablu) ka bhi alag score banta hai.` },
masters: { q: [/who are the masters|masters? (list|kaun|names)|kitne master|what is a? ?master/i],
en: `Masters currently in the scoring data are Avinash, Bablu, Guddu, Kalpesh, Kunal and Manish.
A master looks after processing for a set of parties, so party feedback is also recorded master-wise.`,
hi: `Scoring data mein abhi yeh masters hain: Avinash, Bablu, Guddu, Kalpesh, Kunal aur Manish.
Har master kuch parties ka kaam dekhta hai, isliye party feedback bhi master-wise likha jata hai.` },
qc: { q: [/what (is|does) (the )?qc|qc (kya|matlab|department kya)|quality control/i],
en: `QC means Quality Control. The team checks fabric so faults are caught before it reaches the party.
QC protects our name with parties: a fault found inside the mill costs far less than a complaint.`,
hi: `QC matlab Quality Control. Yeh team kapda check karti hai taaki fault party tak na pahunche.
QC ka kaam hai galti ko mill ke andar hi pakadna, complaint aane se pehle.` },
mis: { q: [/what (is|does) (the )?mis|mis (kya|matlab|ka kaam)/i],
en: `MIS means Management Information System. The team builds the sheets, dashboards and reports that you use.
MIS keeps the company's data correct and visible: scoring, checklists, FMS sheets and reports.`,
hi: `MIS matlab Management Information System. Sheet, dashboard aur report yahi team banati hai.
MIS team scoring, checklist aur FMS ka data sahi aur update rakhti hai.` },
production: { q: [/what does production|production (department )?(kya karta|ka kaam)/i],
en: `Production runs the actual processing of fabric, from machine planning to finished metres.
The Production department keeps machines running and lots moving on time.`,
hi: `Production department kapde ki asli processing karta hai, machine planning se finished meter tak.
Production ka kaam hai machine chalti rahe aur lot time par nikle.` },
stores: { q: [/what is (c|m) ?store|(c|m) ?store (kya|matlab)|color store|maintenance store/i],
en: `We keep separate stores. C Store and Maintenance (M) Store each have their own inventory sheet.
M Store holds maintenance material and C Store is tracked separately. Both appear in the scoring.`,
hi: `Do alag store hain: C Store aur Maintenance (M) Store. Dono ki apni inventory sheet hai.
M Store mein maintenance ka saamaan rehta hai, C Store ka hisaab alag chalta hai.` },
maintenance: { q: [/what does maintenance|maintenance (kya karta|ka kaam)/i],
en: `Maintenance keeps machines and utilities in working order, with planned checks and quick repairs.
A good Maintenance score usually means machine checks are being done on time.`,
hi: `Maintenance team machine aur utility ko chalu rakhti hai, planned check aur repair dono karti hai.
Maintenance time par ho to production kam rukta hai.` },
sales: { q: [/what does (marketing|market|sales)|(marketing|sales) (kya karta|ka kaam)/i],
en: `Market & Sales meets parties, brings orders and follows up on their needs.
The Market & Sales team is the link between our parties and the mill.`,
hi: `Market & Sales team party se milti hai, order laati hai aur follow-up karti hai.
Party aur mill ke beech ki kadi Market & Sales team hai.` },
crm: { q: [/what (is|does) (the )?crm|crm (kya|matlab|ka kaam)/i],
en: `CRM calls parties after delivery, records their feedback and passes any issue to the right person.
CRM stands for customer relationship management. Here it mainly means weekly party feedback calls.`,
hi: `CRM team delivery ke baad party ko call karke feedback leti hai aur issue sahi vyakti tak pahunchati hai.
CRM matlab customer relationship management, yaani party se rishta banaye rakhna.` },
hr: { q: [/what does hr|hr (kya karta|ka kaam)|human resource/i],
en: `HR looks after joining, attendance, employee records and people matters.
For leave, joining papers or attendance questions, please contact the HR team.`,
hi: `HR joining, attendance aur employee records dekhta hai.
Leave, attendance ya joining ke sawal ke liye HR team se miliye.` },
fms: { q: [/what is (an? )?fms|fms (kya|matlab)/i],
en: `FMS means flow management system. Each step has a planned time, an actual time and a person responsible.
An FMS sheet shows where a job is stuck, because every step has its own plan and actual date.`,
hi: `FMS matlab flow management system. Har step ka planned time, actual time aur zimmedar vyakti likha hota hai.
FMS sheet se turant pata chalta hai ki kaam kis step par ruka hai.` },
ims: { q: [/what is (an? )?ims|ims (kya|matlab)/i],
en: `IMS means inventory management system. It records what came into a store, what was issued and what is left.
We use IMS sheets for the C Store and the Maintenance Store.`,
hi: `IMS matlab inventory management system: kya aaya, kya issue hua, kitna bacha.
C Store aur Maintenance Store dono ki IMS sheet hai.` },
marka: { q: [/what is (a )?marka|marka (kya|matlab)/i],
en: `Marka is the short code used for a party, so lots and calls can be identified quickly.
Each party has a marka. The CRM feedback sheet lists calls by master and marka.`,
hi: `Marka party ka chhota code hai, jisse lot aur call turant pehchane jaate hain.
Har party ka apna marka hota hai. CRM sheet mein call master aur marka se likhi jaati hai.` },
finishmtr: { q: [/finish(ed)? (meter|metre|mtr)/i],
en: `Finish meter is the length of fabric ready after processing. It can be less than the grey length because of shrinkage.
Finish metres are used to decide which parties get a feedback call that week.`,
hi: `Finish meter matlab process ke baad taiyaar kapde ki lambai. Shrinkage se yeh grey se kam ho sakti hai.
Feedback call kis party ko karni hai, yeh bhi finish meter dekh kar tay hota hai.` },
reprocess: { q: [/\brf\b|re-?finish|re-?process/i],
en: `Re-processing means a lot has to go through a stage again because of a fault. It costs time, water and colour.
If a party reports a fault that needs RF, give the lot number, metres and a photo so it can be registered.`,
hi: `Re-process matlab fault ki wajah se lot ko dobara chalana. Isme time, paani aur rang teeno lagte hain.
RF ke liye lot number, damage meter aur photo zarur dijiye, tabhi register hoga.` },
systems: { q: [/(which|what|list|kaun ?se|kitne) .*systems?\b/i],
en: `Main systems in use are scoring, checklists, CRM Feedback FMS, printing data, store IMS sheets and the system correction tracker.
Most of our systems run on Google Sheets with Apps Script and AppSheet, managed by the MIS team.`,
hi: `Main systems: scoring, checklist, CRM Feedback FMS, printing data, store ki IMS aur system correction tracker.
Hamare zyadatar system Google Sheets, Apps Script aur AppSheet par chalte hain, MIS team sambhalti hai.` },
contact: { q: [/(contact|phone|mobile|email).*(company|mill|office|bsm|bhaskar)|(company|mill|office) (ka|ki)? ?(contact|phone|number|email)/i],
en: `I don't give out phone numbers in chat. Please ask the mill office or your department head.
For the correct contact, check with the office. Numbers change, and I don't want to give you an old one.`,
hi: `Phone number main chat mein nahi deta. Office ya apne department head se puch lijiye.
Sahi contact ke liye office se puchiye. Number badalte rehte hain, purana dena theek nahi.` }
};
