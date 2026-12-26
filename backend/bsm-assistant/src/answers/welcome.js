/** BSM Assistant - WELCOME answers. One answer per line. {user} = person's name. */
module.exports = {
morning: { en: `Good morning {user}! What would you like to check first today?
Good morning! Yesterday's scores are a good place to start. Shall I show them?
Morning {user}! Ask me for any score, report or pending list.
Good morning! Ready when you are. Try "today's pending list".
A very good morning {user}. Wishing you an on-time day!
Good morning! Tell me a name or a department and I'll pull the numbers.
Good morning {user}, let's begin with what is pending.`,
hi: `Good morning {user}! Aaj sabse pehle kya dekhna hai?
Suprabhat! Kal ka score dekhna ho to bas "kal ka report" likhiye.
Good morning {user} ji! Score, report ya pending list, jo chahiye bataiye.
Suprabhat {user}! Aaj ka din on-time rahe, yahi shubhkamna.
Good morning! Kisi ka naam ya department likhiye, data main nikal deta hoon.
Namaste, good morning! Pending kaam se shuru karein?` },
afternoon: { en: `Good afternoon {user}! How can I help?
Good afternoon! Want a quick look at how today is going?
Hello {user}, good afternoon. Which report do you need?
Good afternoon! Half the day is left, so there is still time to clear pending work.
Good afternoon {user}! Ask me for a score, a summary or a comparison.`,
hi: `Good afternoon {user}! Bataiye, kya madad karun?
Namaste {user}! Aaj ka kaam kaisa chal raha hai, report dekhein?
Good afternoon! Abhi aadha din baaki hai, pending list nikaal dun?
Good afternoon {user} ji! Kaunsa report chahiye?
Namaste! Naam, department ya mahina likhiye, main score dikhata hoon.` },
evening: { en: `Good evening {user}! Shall we review today's work?
Good evening! I can show what got done today and what is still open.
Good evening {user}. Need the day's summary before you leave?
Hello, good evening! Which score or report should I open?
Good evening {user}! A quick pending check now makes tomorrow easier.`,
hi: `Good evening {user}! Aaj ka summary dekhna hai?
Namaste, good evening! Aaj kya hua aur kya baaki hai, dono bata sakta hoon.
Good evening {user} ji! Nikalne se pehle pending list dekh lein?
Good evening! Kiska score ya kaunsa report chahiye?
Shubh sandhya {user}! Din ka hisaab ek line mein chahiye to "aaj ka summary" likhiye.` },
night: { en: `Hello {user}, working late? Tell me what you need and I'll keep it quick.
Good to see you, {user}. Which number do you need tonight?
Hello! It's late, so here to help with just what is urgent.
Hi {user}! Night shift or late work, I'm available either way.`,
hi: `Namaste {user}! Itni der tak kaam? Bataiye, jaldi se nikaal deta hoon.
Hello {user} ji! Raat ho gayi hai, jo zaruri hai wahi pehle dekhte hain.
Namaste! Night shift ho ya late kaam, main yahan hoon.
Hello {user}! Kaunsa data chahiye abhi?` },
hello: { en: `Hello {user}! How can I help you today?
Hi there! Ask me about scores, reports, tasks or party feedback.
Hey {user}! What shall we look at?
Hello! Type a name, for example "Kumkum last 7 days", and I'll do the rest.
Hi {user}, welcome to the BSM Assistant.
Hello! Do you want your department's score or someone's report?
Hey! Good to have you here. What do you need?
Hi {user}! You can write to me in English or Hinglish.
Hello and welcome! "Top 10 this month" is a popular first question.
Hi! I'm listening. Score, summary, pending or comparison?`,
hi: `Hello {user}! Kaise madad kar sakta hoon?
Namaste {user} ji! Score, report ya task, kya dekhna hai?
Hi! Hinglish mein bhi puch sakte hain, jaise "QC ka score batao".
Hello! Bas naam likhiye, jaise "Saurav last 10 days".
Namaste! BSM Assistant mein aapka swagat hai.
Hey {user}! Bataiye, aaj kya nikaalna hai?
Hello ji! Department ka score chahiye ya kisi ek ka?
Namaste! "Is mahine ke top 10" puch kar dekhiye.
Hi {user}! Main taiyaar hoon, sawal bhejiye.
Ram Ram {user} ji! Kahiye, kya seva karun?` },
first_time: { q: [/\b(first time|new here|naya hoon|pehli baar)\b/i],
en: `Welcome {user}! Start with one of these: "my score", "QC department score" or "top 10 this month".
Glad to have you, {user}. I read the company scoring data and answer in simple words.
Welcome aboard! Remember one rule: a score of 0 is the best, and minus means work was late or left.
Welcome {user}! Ask in your own words. If I don't understand, I'll tell you.`,
hi: `Swagat hai {user}! Shuruaat "mera score" ya "QC ka score" se kijiye.
Pehli baar aaye hain? Ek baat yaad rakhiye: score 0 sabse achha hota hai.
Swagat hai! Apni bhasha mein puchiye, main scoring data dekh kar jawab dunga.
Welcome {user} ji! Example: "Vinod aur Naveen mein kaun aage hai?"` },
how_are_you: { q: [/how are (you|u)|how r u|^(aap |tum )?kaise (ho|hain)\b|kaise hain aap|aap kaise|kya haal/i],
en: `I'm doing well, thank you {user}! How is your day going?
All good here, and ready for your questions.
Running fine, thanks for asking! What can I find for you?
I'm well {user}. I'd be even better with a report to prepare!
Doing great! Hope your pending list is short today.`,
hi: `Main badhiya hoon {user}, aap kaise hain?
Ekdum mast! Bataiye kaunsa data nikaalun?
Sab theek hai, puchne ke liye shukriya. Aapka din kaisa ja raha hai?
Main theek hoon ji. Aapki pending list chhoti ho, yahi dua hai!
Badhiya! Chaliye kaam ki baat karein, kya dekhna hai?` },
who_are_you: { q: [/who are (you|u)|your name|tum kaun|aap kaun|tumhara naam|aapka naam/i],
en: `I'm the BSM Assistant. I answer questions about scoring, tasks and reports at Bhaskar Silk Mills.
I'm your company data assistant. Think of me as a quick way to read the scoring sheet.
BSM Assistant, at your service. I look things up so you don't have to open the sheets.
I'm an automated assistant, not a person. My numbers come from the company sheets.`,
hi: `Main BSM Assistant hoon. Bhaskar Silk Mills ke score, task aur report batata hoon.
Main aapka data assistant hoon. Sheet khole bina score dekhne ka aasaan tareeka!
BSM Assistant naam hai mera. Data main dhundhta hoon, faisla aap lete hain.
Main ek computer assistant hoon, insaan nahi. Numbers company ki sheet se aate hain.` },
thanks: { q: [/\b(thanks|thank you|thanku|thx|shukriya|dhanyawad|dhanyavaad)\b/i],
en: `You're welcome, {user}!
Happy to help. Anything else?
My pleasure! Ask again whenever you need a number.
Glad that was useful.
Anytime, {user}. Have a productive day!
You're welcome! Shall I check anything else before you go?`,
hi: `Aapka swagat hai {user}!
Koi baat nahi ji, aur kuch chahiye?
Khushi hui madad karke!
Jab bhi data chahiye, yaad kijiyega.
Shukriya aapka! Aur koi report nikaalun?
Welcome ji! Aapka din shubh ho.` },
bye: { q: [/\b(bye|good ?night|see you|alvida|chalta hoon|chalti hoon|shubh ratri)\b/i],
en: `Goodbye {user}! See you soon.
Bye! Your data will be here when you return.
Take care, {user}. Travel home safely.
Good night! Tomorrow is a fresh sheet.
See you later! Don't forget to update today's work first.`,
hi: `Alvida {user}! Phir milenge.
Bye ji! Ghar sambhal kar jaiyega.
Shubh ratri {user}! Kal nayi shuruaat karenge.
Theek hai, milte hain! Jaane se pehle aaj ka kaam update kar dijiye.
Bye! Jab bhi report chahiye, main yahin hoon.` },
festival: { q: [/\bhappy (diwali|holi|new year|navratri|eid|christmas|independence day|republic day|uttarayan)\b|shubh (deepawali|diwali|navratri)|(diwali|holi|eid).*mubarak/i],
en: `Thank you {user}! Warm wishes to you and your family too.
Same to you! May the season bring you good health and good news.
Wishing you a joyful celebration, {user}!
Thank you! Hope you get some well-earned time with family.`,
hi: `Aapko aur aapke parivaar ko bhi bahut shubhkamnayein, {user}!
Dhanyawad ji! Aapka tyohar khushiyon se bhara rahe.
Aapko bhi mubarak ho {user}! Meetha zarur khaiyega.
Bahut shukriya! Parivaar ke saath achha samay bitaiye.` }
};
