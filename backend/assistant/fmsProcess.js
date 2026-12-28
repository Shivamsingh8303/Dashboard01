// The steps of each FMS: what is done, who does it and the time allowed.
// Copied from the What / Who / When rows of the real FMS sheets on 28 Dec 2026. If a sheet changes, change it here too.
// The chat is open to guests, so these are left out on purpose: party names, phone numbers, claim limits, voucher amounts,
// and the approval chain of the vendor payment and Rokad sheets.
const D = (n) => ({ en: `${n} day${n === 1 ? "" : "s"}`, hing: `${n} din` });
const both = (s) => { const [en, hing = en] = s.split(" // "); return { en, hing }; };
const time = (t) => (t == null ? null : typeof t === "number" ? D(t) : both(t));

const VM = "Vinod Bhai / Mukesh Bhai", SB = "Saurav Bhai", BB = "Bhavesh Bhai", NB = "Neeraj Bhai", MB = "Mahendra Bhai", ACC = "Accountable person";
const EVERY = "Every day // Roz", NEED = "Whenever needed // Jab zarurat ho";

// name: as in System Details. say: the short everyday name. find: how people write it. from: number of the first step after the entry (2 = the entry is step 1).
// start: [what, who, when]. steps: [what, who, days or text, step number if the sheet skips one]
const RAW = [
  { name: "Part Payment", find: /\bpart ?payments?\b/, goal: "Clear part payments quickly, so no party's balance stays open // Part payment jaldi clear ho, kisi party ka balance khula na rahe",
    start: ["Enter the parties that paid only a part, and call them // Jis party ka part payment aaya uski entry aur call", ACC, "As required // Jab zarurat ho"],
    steps: [["Check the data // Data verify karna", "Jayesh Bhai", 7], ["Inform the accountable person // Accountable person ko batana", "PC", 10], ["Inform the Master // Master ko batana", "PC", 15], ["Inform Mahendra Bhai // Mahendra Bhai ko batana", "PC", 25], ["Inform Excise // Excise ko batana", "PC", 30]] },
  { name: "Old Grey to Program", find: /\bold grey( to program)?\b/, goal: "Find grey lying for more than 120 days without a program and decide what to do with it // 120 din se zyada bina program pada grey dhoondhna aur uska faisla karna",
    start: ["Take the list of old lots from the ERP // ERP se purane lots ki list lena", "PC", "Every month // Har mahine"],
    steps: [["Paste the 120+ days grey stock from Decent Software // Decent Software se 120+ din wala grey stock paste karna", "Jyoti", "By the 5th of the month // Mahine ki 5 tareekh tak"], ["Share the list and decide what to do with the grey // List share karke tay karna ki grey ka kya karna hai", "Master", 15], ["Confirm with the customer: letter signing, GR or claim // Customer se final decision: letter sign, GR ya claim", "CRR", 15], ["GR, take the grey in the mill account, or adjust it // GR, mill account me lena, ya adjustment", "Chhotan", 10], ["Help ticket: solve Chhotan's problem // Help ticket: Chhotan ki problem solve karna", VM, 7], ["Take the grey in the mill account register // Grey ko mill account register me lena", "Chhotan", 10], ["Make the entry in Decent Software // Decent Software me entry karna", "Mahesh (Excise)", 2], ["Help ticket, if step 4 is more than 30 days late // Help ticket, jab step 4 me 30 din se zyada ho jaye", VM, 7]] },
  { name: "Whats App Complain", say: "WhatsApp Complain", from: 2, find: /\b(whats ?app )(complain\w*)\b|\bcomplain\w* fms\b/, goal: "Solve every customer complaint on time // Har customer complaint time par solve karna",
    start: ["Register the complaint and inform the team // Complaint register karke team ko batana", "Jayesh / CRM", NEED],
    steps: [["Check the complaint at the check points // Check point par complaint check karna", "Alka", 2], ["Second check point and review // Doosra check point aur review", "Danbahadur", 5], ["Reply to the customer // Customer ko reply karna", "Jayesh / Master", 7], ["Close the complaint // Complaint close karna", "Jayesh", 1], ["Review the complaint // Complaint review karna", SB, 1], ["Verify the closure with the customer by template // Template bhejkar closure verify karna", "Roshani (CRM)", 1], ["Talk to the Master about late complaints // Late complaint par Master se baat karna", "Ayush Sir", 3], ["Send the customer the time limit template and video // Customer ko time limit ka template aur video bhejna", "Jayesh", 2]] },
  { name: "Cheque Return", find: /\b(cheque|check|chq) (return|bounce)\w*\b/, goal: "Recover the payment quickly when a cheque is returned // Cheque return hone par payment jaldi lena",
    start: ["Enter returned and held cheques // Return aur hold cheque ki entry", "Khushi", "When required // Jab zarurat ho"],
    steps: [["Check the data and confirm // Data check karke confirm karna", "Kuldip Bhai", 3], ["Follow up if the cheque bounced // Cheque bounce hua to follow up karna", ACC, 2]] },
  { name: "Part Grey Balance", find: /\bpart grey( balance)?\b/, goal: "Find and deliver the small balance left from a lot // Lot ka bacha hua thoda maal dhoondhkar deliver karna",
    start: ["Take the data from the software // Software se data lena", "CRM", "8th, 18th and 28th // 8, 18 aur 28 tareekh"],
    steps: [["Enter the folding pending lots from the signed book // Signed book se folding pending lot ki entry", "PC (Roshani)", 1], ["Follow up with the Master // Master se follow up", "CRM", 4], ["Search for the goods, or adjust them // Maal dhoondhna, ya adjust karna", "Chhotan", 3], ["Find where it went missing and make the voucher // Kahan se missing hua, uska voucher banana", VM, 4], ["Final follow up // Aakhri follow up", VM, 5]] },
  { name: "RF", from: 2, find: /\brf\b/, goal: "Reduce RF and return the goods to the party on time // RF kam karna aur maal party ko time par lautana",
    start: ["Register the RF and inform the team // RF register karke team ko batana", "Jayesh / CRM", NEED],
    steps: [["Grey check point: sikka, metres and colour cutting // Grey check point: sikka, meter aur colour cutting", "PC / Grey supervisor", 2], ["RF check point with checker man report and job card // Checker man report aur job card se RF check point", "Alka", "30 minutes // 30 minute"], ["Review the RF form // RF form review karna", "Danbahadur", 2], ["Generate the new lot number // Naya lot number banana", "Sudha", 3], ["Track the dispatch // Dispatch track karna", "Sudha", 3], ["Follow up if delivery is more than 7 days late // Delivery 7 din se zyada late ho to follow up", VM, 21], ["Second follow up with the Master // Master se doosra follow up", "Roshani", 5]] },
  { name: "A+ Party Grey inward", find: /\ba (plus )?(party )?(non )?grey( inward)?\b|\ba plus party\b/, goal: "Bring back A and A+ parties whose grey has stopped // Jin A aur A+ party ka grey band hua unse grey wapas lana",
    start: ["Take the non grey party list from the MIS weekly report // MIS weekly report se non grey party ki list", "CRM", "Every 7 days // Har 7 din"],
    steps: [["Visit or call the party // Party ko visit ya call", "Market team / Accountable person", 7], ["Visit or call the party // Party ko visit ya call", "Nayan Bhai / Mahendra Bhai / Ravi Bhai", 7], ["Call the party // Party ko call", "Master", 7], ["Call the party // Party ko call", SB, 7]] },
  { name: "B and C party grey inward", find: /\bb (and |aur )?c (party )?(grey )?(inward)?|\bb c party\b/, goal: "Bring back B and C parties that sent no grey last month // Jin B aur C party ka pichhle mahine grey nahi aaya unse grey lana",
    start: ["List the parties with no grey last month // Jis party ka last month grey nahi aaya uski list", "CRM", "Every 30 days // Har 30 din"],
    steps: [["Visit or call the party // Party ko visit ya call", "Market team / Accountable person", 7], ["Visit or call the party // Party ko visit ya call", "Nayan Bhai / Mahendra Bhai / Ravi Bhai", 7], ["Follow up with the party // Party se follow up", "Master", 7], ["Call the party // Party ko call", MB, 7], ["Fill the party close form and take the signs // Party close form bharkar sign lena", "Jyoti", 5]] },
  { name: "Inquiry, Dream Customers to Grey", say: "Dream Customers", find: /\b(inquiry|enquiry|dream customers?|crm v ?2)\b( to grey)?/, goal: "Turn a new inquiry or dream customer into a grey order // Nayi inquiry ya dream customer se grey lana",
    start: ["Enter the inquiry // Inquiry ki entry", "Marketing team", NEED],
    steps: [["Personal visit // Personal visit", ACC, "Within 2 days // 2 din ke andar"], ["Personal visit // Personal visit", "Mahendra Bhai + Accountable person", 7], ["Personal visit // Personal visit", "Mahendra Bhai + Master", "Within 10 days // 10 din ke andar"], ["Personal visit // Personal visit", ACC, "Within 7 days // 7 din ke andar"], ["Call or visit // Call ya visit", SB, "After 25 days // 25 din baad"]] },
  { name: "SCOT Customers FMS", find: /\bscot( customers?)?\b/, goal: "Reach customers whose grey has gone down and solve their issue // Jin customer ka grey kam hua unse baat karke issue solve karna",
    start: ["Take the list from the MIS weekly report // MIS weekly report se list lena", "CRM", "Every 7 days // Har 7 din"],
    steps: [["Check delivery, RF, payment and complaints, then call the customer // Delivery, RF, payment aur complaint check karke customer ko call", "Sales coordinator", 4], ["Call or meet the customer // Customer ko call ya meeting", ACC, 3], ["Call or meet the customer // Customer ko call ya meeting", "Nayan Bhai / Mahendra Bhai / Ravi Bhai", 3], ["Call or meet the customer // Customer ko call ya meeting", "QC Manager", 5], ["Update the Master // Master ko update dena", "PC", 3], ["Call and meet the customer // Customer ko call aur meeting", SB, 3]] },
  { name: "Sample to 50000 mtr", find: /\bsample( to 50000( mtr| meter| metre)?)?\b/, goal: "Take a new party from its first sample to 50,000 metres // Nayi party ko pehle sample se 50,000 meter tak le jana",
    start: ["Take newly added parties from CRM V2 // CRM V2 se nayi judi party lena", "PC", EVERY],
    steps: [["Send the thank you note and update the expected delivery date // Thank you note bhejna aur delivery date update karna", "Sales coordinator", null, 1], ["Plan the program and delivery date with the Master and customer // Master aur customer ke saath program aur delivery date tay karna", "CRR", 2, 2], ["Call the customer for feedback // Customer se feedback lena", "Sales coordinator", "2 days after delivery // Delivery ke 2 din baad", 4], ["Contact the department if there is an issue // Issue ho to department se baat karna", "CRR", "1 day after feedback // Feedback ke 1 din baad", 5], ["Check if new grey came in // Naya grey aaya ya nahi check karna", "Sales coordinator", "20 days after delivery // Delivery ke 20 din baad", 6], ["Follow up if no grey came // Grey nahi aaya to follow up", "Sales person", "7 days after step 6 // Step 6 ke 7 din baad", 7]] },
  { name: "CRM Feedback Call FMS", find: /\b(crm )?feedback calls?\b|\bcrm feedback\b/, goal: "Call parties after delivery and solve what they report // Delivery ke baad party ko call karke unki problem solve karna",
    start: ["Take the party list from the ERP // ERP se party list lena", "Roshani", "Every Monday // Har Monday"],
    steps: [["Feedback call to the party // Party ko feedback call", "Roshani", null], ["Update the Master // Master ko update dena", "Roshani", 2], ["Solve a quality issue // Quality issue solve karna", VM, 2], ["Solve a delivery issue // Delivery issue solve karna", VM, 2], ["Solve a payment issue // Payment issue solve karna", MB, 2], ["Rate issue: update // Rate issue: update dena", "Market person", 2], ["Solve a rate issue // Rate issue solve karna", BB, 3], ["Call the party, verify and close // Party ko call karke verify aur close karna", "Roshani", 1], ["If the call was not received, update the CRR team // Call receive nahi hua to CRR team ko batana", "Roshani", 3]] },
  { name: "Claim form", from: 2, find: /\bclaims?( form)?\b/, goal: "Get every claim checked, signed and answered to the party // Har claim check aur sign hokar party ko jawab mile",
    start: ["Enter the claim // Claim ki entry", "Jayesh", NEED],
    steps: [["Sign // Sign", MB, 1], ["Sign // Sign", "Master", 1], ["QC sign // QC sign", VM, 1], ["Sign // Sign", NB, 1], ["Director sign // Director sign", SB, 1], ["Director sign // Director sign", BB, 1], ["Receive the signed form // Sign hua form lena", "Jayesh", 1], ["Update the party // Party ko update dena", "Jayesh", 2], ["If the party does not accept, convince it // Party na maane to use samjhana", "CRR person", 2], ["Still not accepted: convince the party // Phir bhi na maane to party ko samjhana", "Master", 2], ["Last stage: update the directors // Aakhri stage: directors ko update", "Bhavesh Bhai / Saurav Bhai", 2]] },
  { name: "Help Ticket Fms", find: /\bhelp ?tickets?\b/, goal: "Send a customer's problem to the right person and solve it // Customer ki problem sahi person tak bhejkar solve karna",
    start: ["Enter the ticket from the CRR Checklist // CRR Checklist se ticket ki entry", "Jyoti", "When a ticket comes // Jab ticket aaye"],
    steps: [["Quality issue // Quality issue", VM, 2], ["Delivery issue // Delivery issue", VM, 2], ["Rate issue // Rate issue", BB, 2], ["Rate issue, next level // Rate issue, agla level", SB, 2]] },
  { name: "Repairing", from: 2, find: /(?<!it )\brepairing( items?)?\b/, goal: "Get every repairing item back on time, so machines do not stop // Har repairing item time par wapas aaye, taaki machine na ruke",
    start: ["Enter the item sent for repairing // Repairing ke liye gaye item ki entry", "MIS", NEED],
    steps: [["Follow up with the supplier // Supplier se follow up", "Ankit Bhai", "2 days before the delivery date // Delivery date se 2 din pehle"], ["Receive the material // Material receive karna", "Security", "On the delivery date // Delivery date par"], ["Check the received material // Aaya hua material check karna", "Maintenance team (Sudhakar)", 3], ["If it is not OK, make a new GP and delivery date // Theek na ho to naya GP aur delivery date banana", "Store (Ankit)", 3]] },
  { name: "IT Repairing FMS", find: /\bit repairing\b|\bit (problem|fms|complain\w*)\b/, goal: "Solve computer and IT problems on time // Computer aur IT ki problem time par solve karna",
    start: ["Fill the Google form when there is an IT problem // IT problem hone par Google form bharna", "User", "As required // Jab zarurat ho"],
    steps: [["Visit and check // Jaakar check karna", "Sachin & Ashish", "1 hour // 1 ghanta"], ["Call an outside agency for repair // Repair ke liye bahar ki agency ko bulana", "Sachin & Ashish", 2], ["Raise the requirement // Requirement banana", "Sachin & Ashish", 2], ["Make the PO form // PO form banana", "Sachin & Ashish", 2], ["Approve the PO // PO approve karna", "Bhavesh Bhai / Ayush Bhai", 2], ["Send the PO to the party // Party ko PO bhejna", "Sachin & Ashish", 1], ["Receive the material // Material receive karna", "Sachin & Ashish", 3], ["Install it // Install karna", "Sachin & Ashish", 1], ["Take feedback from the user // User se feedback lena", "Pankaj & Ashish", 1]] },
  { name: "Google Form + Admin Task Mgmt FMS", say: "Admin Task", find: /\badmin tasks?( mgmt| management)?\b|\btask fms\b/, goal: "Finish every admin and maintenance request on time // Admin aur maintenance ki har request time par puri karna",
    start: ["Raise the request // Request banana", "Requestor", "As required // Jab zarurat ho"],
    steps: [["Remind the department and take a date // Department ko reminder dekar date lena", "PC (Sheetal)", "About 2 hours // Lagbhag 2 ghante"], ["Complete the task // Task pura karna", "Doer", "As committed // Commitment ke hisab se"], ["Confirm that the task is complete // Task pura hua, yeh confirm karna", "Requestor", "As committed // Commitment ke hisab se"]] },
  { name: "Recruitment + Induction", say: "Recruitment", find: /\brecruitment( induction)?\b|\bhiring\b/, goal: "Hire the right person on time // Sahi candidate time par lana",
    start: ["Raise the vacancy with the MRF form // MRF form se vacancy banana", "Department head", NEED],
    steps: [["Collect the biodata // Biodata lena", "JP", null], ["Shortlist the CV // CV shortlist karna", "JP", 3], ["First interview // Pehla interview", "Recruiter", 3], ["Second interview // Doosra interview", "Department head", 3], ["Third interview // Teesra interview", SB, 3], ["Selection // Selection", "HR department", 3]] },
  { name: "Staff exit Interview FMS", find: /\b(staff )?exit( interview)?\b/, goal: "Know why a staff member is leaving and finish the exit properly // Staff kyu ja raha hai yeh jaanna aur exit sahi se pura karna",
    start: ["Enter the employee's details // Employee ki detail bharna", "HR", "When someone resigns // Jab koi resign kare"],
    steps: [["Meet the employee // Employee se milna", "HOD", 2], ["Meet the employee // Employee se milna", "HR", 2], ["Meet the employee // Employee se milna", BB, 15], ["Meet the employee // Employee se milna", SB, 2], ["Fill the exit NOC form // Exit NOC form bharna", "HR department", 2]] },
  { name: "Weak Contractor FMS", find: /\bweak contractors?\b/, goal: "Help contractors who are short of workers or losing them // Jin contractor ke paas worker kam hain ya chhod rahe hain unki madad karna",
    start: ["Enter the last three months' contractor data // Pichhle teen mahine ka contractor data bharna", "HR", "16th of every month // Har mahine ki 16 tareekh"],
    steps: [["Meet the contractor: score, reason and support needed // Contractor se milna: score, reason aur kya support chahiye", "HR head (Naveen)", 3], ["Meet the contractor // Contractor se milna", "Production Manager (Vinod)", 3], ["Meet the contractor // Contractor se milna", NB, 3], ["Meet the contractor // Contractor se milna", BB, 1]] },
  { name: "EM SCORE FMS", find: /\bem scores?\b/, goal: "Find out why a score is low (worse than -30) and help the person // Score -30 se kharab kyu hai yeh jaanna aur madad karna",
    start: ["List people whose score is worse than -30 // Jinka score -30 se kharab hai unki list", "PC", "Every Thursday // Har Thursday"],
    steps: [["Find the reason for the low score // Kam score ka reason nikalna", "Jyoti", 1], ["Meeting with the person // Us person ke saath meeting", "Dhaval", 1], ["Meeting with Saurav Bhai // Saurav Bhai ke saath meeting", SB, 1]] },
  { name: "Repeat Breakdown", find: /\b(repeat )?breakdowns?\b/, goal: "Stop the same breakdown from coming again on a machine // Ek machine par wahi breakdown baar baar na aaye",
    start: ["Take the repeated breakdowns from PMS Breakdown All // PMS Breakdown All se repeat breakdown lena", "PC", EVERY],
    steps: [["Solve the breakdown // Breakdown solve karna", VM, 2], ["Solve the breakdown // Breakdown solve karna", "Paresh Bhai", 2], ["Solve the breakdown // Breakdown solve karna", "Nikunj Bhai", 2], ["Solve the breakdown // Breakdown solve karna", NB, 2], ["Call the manufacturer // Manufacturer ko call karna", BB, 2]] },
  { name: "Maintainance Spare Cost", say: "Repeat Spare Part", find: /\b(repeat )?spare( parts?)?( costs?)?\b/, goal: "Control cost by checking parts that are changed again and again // Baar baar badalne wale part check karke cost control karna",
    start: ["Enter a part that was issued again within 6 months // 6 mahine ke andar dobara issue hue part ki entry", "Store", "When it repeats // Jab repeat ho"],
    steps: [["Store check: old part, photo, reason, warranty and location // Store check: purana part, photo, reason, warranty aur location", "Ankit Bhai (Store)", 1], ["Tell the accountable person // Accountable person ko batana", "Pradeep Bhai", 2], ["Escalate // Aage batana", "Paresh Bhai", 2], ["Escalate // Aage batana", "Nikunj Bhai", 2], ["Escalate // Aage batana", "Ayush Sir", 3], ["Escalate // Aage batana", BB, 3]] },
  { name: "Q.c & Prod. Review fms", say: "QC Production Review", find: /\b(qc|q c) (and |aur )?(prod|production) review\b|\bqc (damage|book)\b/, goal: "Take action on major QC faults and stop them from repeating // QC ki badi galti par action lena taaki dobara na ho",
    start: ["Enter the major points from the QC book // QC book se major entry karna", "Alka", "On a major entry // Major entry hone par"],
    steps: [["Warning 1 // Warning 1", "Alka", 2], ["Warning 2 // Warning 2", VM, 2], ["Voucher 1 // Voucher 1", VM, 2], ["Voucher 2 // Voucher 2", NB, 2], ["Final settlement (hisab) // Hisab", "Neeraj Bhai & HR", 2]] },
  { name: "FMS Jet Reprocess", find: /\bjet re ?process(ing)?\b/, goal: "Find the reason for jet reprocess and reduce it // Jet reprocess ka reason nikalkar use kam karna",
    start: ["Copy the data from PMS jet production // PMS jet production se data copy karna", "PC", EVERY],
    steps: [["Fill the details of the reason // Reason ki detail bharna", "Production team", 2], ["Warning 1 // Warning 1", "Production team", 1], ["Warning 2, after 2 reprocesses // Warning 2, 2 reprocess ke baad", "Production team", 1], ["Warning to operator and incharge, after 3 reprocesses // Operator aur incharge ko warning, 3 reprocess ke baad", VM, 1], ["Voucher, after 4 reprocesses // Voucher, 4 reprocess ke baad", VM, 1], ["Final settlement (hisab) // Hisab", "Naveen Bhai & Neeraj Bhai", null]] },
  { name: "FMS Jet Batch Size", find: /\bjet batch( size)?\b/, goal: "Run jets with the standard batch size // Jet me standard ke hisab se batch chalana",
    start: ["Copy the data from PMS jet production // PMS jet production se data copy karna", "PC", EVERY],
    steps: [["Understand the programming with the Master and follow the standard // Master se programming samajhkar standard ke hisab se batch karna", VM, 3], ["Only when the party count is above 8 // Party count 8 se zyada ho tabhi", BB, 3], ["Only when the party count is above 12 // Party count 12 se zyada ho tabhi", SB, 3]] },
  { name: "02 FMS Drum Batch Size", say: "Drum Batch Size", find: /\bdrum batch( size)?\b/, goal: "Run drums with the standard batch size // Drum me standard ke hisab se batch chalana",
    start: ["Copy the data from PMS drum production // PMS drum production se data copy karna", "PC", EVERY],
    steps: [["Understand the programming with the Master and follow the standard // Master se programming samajhkar standard ke hisab se batch karna", VM, 3], ["Only when the party count is above 8 // Party count 8 se zyada ho tabhi", BB, 3], ["Only when the party count is above 12 // Party count 12 se zyada ho tabhi", SB, 3]] },
  { name: "FMS Billing Per Machine", find: /\bbilling( per machine)?\b/, goal: "Find out why a machine's billing is low // Machine ki billing kam kyu hai yeh nikalna",
    start: ["Copy the data from the master wise report // Master wise report se data copy karna", "Vikas 2", "Every week // Har hafte"],
    steps: [["Fill the reason and next action // Reason aur next action bharna", VM, 3], ["Fill the reason // Reason bharna", NB, 3], ["Fill the reason // Reason bharna", "Nikunj Bhai", 3], ["Fill the reason // Reason bharna", "Master", 3], ["Confirm the reason // Reason confirm karna", BB, 3], ["Confirm the reason // Reason confirm karna", SB, 3]] },
  { name: "FMS Quality wise Party wise Costing", say: "Party wise Costing", find: /\bquality (wise )?(party (wise )?)?costing\b|\bparty wise costing\b/, goal: "Find out why the cost of a quality or party is high // Kisi quality ya party ki costing zyada kyu hai yeh nikalna",
    start: ["Copy the data from the detailed sheet // Detailed sheet se data copy karna", "Monika", "Every month // Har mahine"],
    steps: [["Fill the reason // Reason bharna", "Responsible Master", 5], ["Confirm the reason // Reason confirm karna", BB, 5], ["Confirm the reason // Reason confirm karna", SB, 5]] },
  { name: "FMS DESIGN WISE COSTING V2.0 (07_2025)", say: "Design wise Costing", find: /\bdesign (wise )?costing\b/, goal: "Find out why the cost of a design is high // Kisi design ki costing zyada kyu hai yeh nikalna",
    start: ["Copy the data from the design wise costing sheet // Design wise costing sheet se data copy karna", "PC", "Every week // Har hafte"],
    steps: [["Fill the reason // Reason bharna", "Vinod Patel", 3], ["Confirm the reason // Reason confirm karna", "Master matching person", 3], ["Check if the recipe is OK // Recipe sahi hai ya nahi check karna", "Rajesh Panchal", 3], ["Confirm the reason // Reason confirm karna", BB, 3]] },
  { name: "Colour Costing", find: /\bcolou?r costing\b|\bchemical costing\b/, goal: "Control the colour and chemical cost // Colour aur chemical ki cost control karna",
    start: ["Enter items above the standard for 2 days // Jo 2 din se standard se upar chal raha hai uski entry", "Monika", "When it is high // Jab zyada ho"],
    steps: [["Check any change in recipe and quantity // Recipe aur quantity me badlav check karna", "Responsible person", 2], ["Update // Update", null, 2], ["Update Rajesh Bhai // Rajesh Bhai ko update", "Rajesh Bhai", 2], ["Update Bhavesh Bhai // Bhavesh Bhai ko update", BB, 2], ["Update Saurav Bhai // Saurav Bhai ko update", SB, null]] },
  { name: "FMS-Inward", find: /\b(coal|fms) inward\b|\binward fms\b/, goal: "Move the inward papers to accounts and the final summary on the same day // Inward ke paper usi din accounts aur final summary tak pahunchana",
    note: "These are the coal inward steps. Colour and maintenance have their own tabs in the same file. // Yeh coal inward ke steps hain. Colour aur maintenance ke alag tab usi file me hain.",
    start: ["Coal inward comes in // Coal inward aata hai", "Security", "On the inward date // Inward date par"],
    steps: [["Give the inward to Monika (QC) // Inward Monika (QC) ko dena", "Security", "10:30"], ["Give the inward to Ayush Bhai // Inward Ayush Bhai ko dena", "Monika", "12:00"], ["Give the inward to Neeraj Bhai // Inward Neeraj Bhai ko dena", "Ayush Bhai", "13:00"], ["Give the inward to Accounts // Inward Accounts ko dena", NB, "14:00"], ["Give the summary to Bhavesh Bhai // Summary Bhavesh Bhai ko dena", "Pankaj Bhai (Accounts)", "15:00"], ["Give the summary to Monika for filing // Filing ke liye summary Monika ko dena", BB, "18:00"]] },
  { name: "Water Saving Drum (Drum/Batch) + (Jet/Batch)", say: "Water Saving", find: /\bwater( saving| consumptions?)?\b/, goal: "Save water on machines that use more than the standard // Jo machine standard se zyada paani leti hai usme paani bachana",
    start: ["Enter machines above the standard unit for 3 days // Jis machine ke unit 3 din se standard se upar hain uski entry", "Khushi", NEED],
    steps: [["Meet the operator and incharge, explain the standard and warn // Operator aur incharge ko standard samjhana aur warning dena", "Shweksha", 3], ["Update the Production Manager // Production Manager ko update", VM, 3], ["Update Ayush Sir // Ayush Sir ko update", "Ayush Sir", 3], ["Update Bhavesh Bhai // Bhavesh Bhai ko update", BB, 3], ["If not solved, update Saurav Bhai // Solve na ho to Saurav Bhai ko update", SB, 3]] },
  { name: "Boiler", find: /\b(boiler|boilar)( reading)?\b/, goal: "Keep boiler and thermopack units near the standard // Boiler aur thermopack ke unit standard ke paas rakhna",
    start: ["Enter readings away from the standard for 2 days // Jo reading 2 din se standard se alag hai uski entry", "Monika", NEED],
    steps: [["Follow up with the Boiler Master // Boiler Master se follow up", "Boiler Master", 3], ["Follow up // Follow up", "Paresh Bhai", 3], ["Update ECS // ECS ko update", "Priti & ECS", 3], ["Update Neeraj Bhai // Neeraj Bhai ko update", NB, 3], ["If not solved, update Bhavesh Bhai // Solve na ho to Bhavesh Bhai ko update", BB, 3]] },
  { name: "Electricity consumption", find: /\belectric(ity)?( units?)?( consumptions?)?\b/, goal: "Save electricity on machines that use more than the standard // Jo machine standard se zyada bijli leti hai usme bijli bachana",
    start: ["Enter machines above the standard unit for 3 days // Jis machine ke unit 3 din se standard se upar hain uski entry", "Monika", NEED],
    steps: [["Follow up with the responsible person // Responsible person se follow up", "Anuranjan Bhai", 3], ["Update Paresh Bhai // Paresh Bhai ko update", "Paresh Bhai", 3], ["Update ECS // ECS ko update", "Salim (ECS)", 3], ["If not solved, update Neeraj Bhai // Solve na ho to Neeraj Bhai ko update", NB, 3], ["If not solved, update Bhavesh Bhai // Solve na ho to Bhavesh Bhai ko update", BB, 3]] },
  { name: "5s Red Tag Register", find: /\b(5s )?red tags?( register)?\b/, goal: "Clear red tag areas and keep every area sorted // Red tag area clear karna aur har area saaf rakhna",
    start: ["Take the red tag areas from the sorting data // Sorting data se red tag area lena", "PC", EVERY],
    steps: [["Warn the area leader // Area leader ko warning dena", "Floor leader", 1], ["Voucher to the area and floor leader // Area leader aur floor leader ka voucher", VM, "As planned // Plan ke hisab se"]] },
];

export const PROCESSES = RAW.map((p) => {
  const from = p.from || 1;
  return {
    name: p.name, say: (p.say || p.name).replace(/\s*fms\s*/gi, " ").trim(), find: p.find, goal: both(p.goal), note: p.note ? both(p.note) : null,
    start: { no: from === 2 ? 1 : null, what: both(p.start[0]), who: p.start[1], when: both(p.start[2]) },
    steps: p.steps.map(([what, who, t, no], i) => ({ no: no ?? i + from, what: both(what), who, time: time(t) })),
  };
});
const allSteps = (p) => (p.start.no ? [{ no: p.start.no, what: p.start.what, who: p.start.who, time: p.start.when }, ...p.steps] : p.steps);

/* ---------- understanding ---------- */
const norm = (q) => ` ${q.toLowerCase().replace(/\+/g, " plus ").replace(/&/g, " and ").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
const FILL = new Set(("the a an is are was of for in on to and or me my please tell show give explain about list all each every its it this that there does do did how what which many much has have take takes taken takes needed after be been " +
  "ka ki ke ko kya hai hain ho hota hoti hote kaise kese batao bataiye bata do dikhao samjhao mujhe se me mein par aur ye yeh wo woh sab sabhi har kaunsa kaunse kaun kon kis kiska kitne kitna kitni kab tak lagta lagte lagti karta karti karte karna raha jata jaati chalta chalti banaya bana hua abhi liye kisliye " +
  "fms system systems checklist sheet work works working kaam process processes procedure flow step steps stage stages workflow who whom doer doers person responsible does handles time tat day days din long limit deadline allowed purpose goal aim use benefit fayda why kyu kyun kyon matlab reason entry enter data start starts begin begins shuru pehla first last final aakhri akhri full complete poora pura detail details name names log people").split(" "));
const INTENT = [
  ["purpose", /\b(purpose|goal|aim|benefit|fayda|why|kyu|kyun|kyon|kisliye|kis liye)\b/],
  ["start", /\b(entry|start|starts|begin|begins|shuru)\b/],
  ["count", /\b(how many|kitne|kitni|number of) (steps?|stages?)\b|\b(steps?|stages?) kitn[ei]\b/],
  ["time", /\b(time|tat|days?|din|how long|deadline|limit)\b/],
  ["who", /\b(who|kaun|kon|doers?|responsible|kiska|log|people)\b/],
  ["process", /\b(process|procedure|flow|workflow|steps?|stages?|kaise|kese|how)\b/],
];
const ORDINAL = { first: 1, pehla: 1, last: -1, final: -1, aakhri: -1, akhri: -1 };

// -> { process, intent, no? } or null. Strict: one word that is not understood and the question goes on to the other answers.
export function parseProcess(question) {
  const q = norm(question);
  for (const p of PROCESSES) {
    const full = norm(p.name);
    if (!q.includes(full) && !p.find.test(q)) continue;
    let rest = q.includes(full) ? q.replace(full, " ") : q.replace(p.find, " ");
    const named = PROCESSES.filter((x) => x !== p && x.find.test(rest));
    if (named.length) continue; // two systems in one question
    const nth = rest.match(/\b(?:step|stage) (\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th|va|wa)? (?:step|stage)\b/);
    let no = nth ? Number(nth[1] || nth[2]) : null;
    if (nth) rest = rest.replace(nth[0], " step ");
    const words = rest.trim().split(/\s+/).filter(Boolean);
    if (!words.every((w) => FILL.has(w))) return null;
    if (/\bon time\b/.test(rest)) return null;
    const ord = words.find((w) => w in ORDINAL);
    if (no == null && ord && /\b(step|stage)\b/.test(rest)) no = ORDINAL[ord];
    if (no != null) return { process: p, intent: "step", no };
    const hit = INTENT.find(([, re]) => re.test(rest));
    return hit ? { process: p, intent: hit[0] } : null;
  }
  return null;
}
export const findProcess = (name) => PROCESSES.find((p) => norm(p.name) === norm(name)) || PROCESSES.find((p) => p.find.test(norm(name))) || null;

/* ---------- answering ---------- */
const T = {
  en: { process: (p, n) => `${p.name} has ${n} steps:`, count: (p, n) => `${p.name} has ${n} steps.`, who: (p) => `Who does what in ${p.name}:`, time: (p) => `Time allowed in ${p.name}:`,
    goal: "Purpose", start: (p, s) => `${p.name} starts with: ${s.what.en}.\n- Who: ${s.who}\n- When: ${s.when.en}`, begin: "Start", noTime: "no fixed time in the sheet", noWho: "not written in the sheet",
    step: (p, s) => `${p.name}, step ${s.no}: ${s.what.en}.`, whoL: "Who", timeL: "Time", noStep: (p, no, l) => `${p.name} has no step ${no}. Its steps are ${l}.` },
  hing: { process: (p, n) => `${p.name} me ${n} steps hain:`, count: (p, n) => `${p.name} me ${n} steps hain.`, who: (p) => `${p.name} me kaun kya karta hai:`, time: (p) => `${p.name} me har step ka time:`,
    goal: "Maksad", start: (p, s) => `${p.name} yahan se shuru hota hai: ${s.what.hing}.\n- Kaun: ${s.who}\n- Kab: ${s.when.hing}`, begin: "Shuruaat", noTime: "sheet me fixed time nahi hai", noWho: "sheet me nahi likha hai",
    step: (p, s) => `${p.name}, step ${s.no}: ${s.what.hing}.`, whoL: "Kaun", timeL: "Time", noStep: (p, no, l) => `${p.name} me step ${no} nahi hai. Iske steps: ${l}.` },
};
export function processAnswer(question, l) {
  const r = parseProcess(question);
  if (!r) return null;
  const { process: p, intent } = r, t = T[l], steps = allSteps(p), who = (s) => s.who || t.noWho, when = (s) => s.time?.[l] || t.noTime;
  const begin = p.start.no ? "" : `${t.begin}: ${p.start.what[l]} (${p.start.who}, ${p.start.when[l]})\n`;
  const note = p.note ? `\n${p.note[l]}` : "";
  let text;
  if (intent === "step") {
    const s = r.no === -1 ? steps.at(-1) : steps.find((x) => x.no === r.no);
    text = s ? `${t.step(p, s)}\n- ${t.whoL}: ${who(s)}\n- ${t.timeL}: ${when(s)}` : t.noStep(p, r.no, steps.map((x) => x.no).join(", "));
  } else if (intent === "purpose") text = `${p.name}. ${t.goal}: ${p.goal[l]}.`;
  else if (intent === "start") text = t.start(p, p.start);
  else if (intent === "count") text = `${t.count(p, steps.length)}\n${steps.map((s) => `${s.no}. ${s.what[l]}`).join("\n")}`;
  else if (intent === "who") text = `${t.who(p)}\n${begin}${steps.map((s) => `${s.no}. ${who(s)}: ${s.what[l]}`).join("\n")}`;
  else if (intent === "time") text = `${t.time(p)}\n${steps.map((s) => `${s.no}. ${s.what[l]}: ${when(s)}`).join("\n")}`;
  else text = `${t.process(p, steps.length)}\n${begin}${steps.map((s) => `${s.no}. ${s.what[l]}: ${who(s)}, ${when(s)}`).join("\n")}\n${t.goal}: ${p.goal[l]}.`;
  return { fn: `process:${intent}`, text: text + (intent === "purpose" ? "" : note), suggestions: [`${p.say} FMS steps`, `${p.say} FMS time`, `${p.name.slice(0, 60)} system score`].filter((s) => parseProcess(s)?.intent !== intent) };
}

// For the AI: the same facts, for questions worded in another way.
export function processForAi(name) {
  const p = findProcess(String(name || ""));
  if (!p) return { notFound: "process", asked: name, suggestions: PROCESSES.map((x) => x.name) };
  return { system: p.name, purpose: p.goal.en, start: { what: p.start.what.en, who: p.start.who, when: p.start.when.en }, steps: allSteps(p).map((s) => ({ step: s.no, what: s.what.en, who: s.who || "not written in the sheet", time: s.time?.en || "no fixed time" })), ...(p.note ? { note: p.note.en } : {}) };
}

// The questions this file answers, used by the tests and the question list.
export function processQuestions() {
  return PROCESSES.flatMap((p) => {
    const n = `${p.say} FMS`;
    return [`${n} ka process kya hai`, `${n} me kitne steps hain`, `${n} me kaun kya karta hai`, `${n} me har step ka time kitna hai`, `${n} ka purpose kya hai`,
      ...allSteps(p).map((s) => `${n} step ${s.no} kaun karta hai`)];
  });
}
