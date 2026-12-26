import type { Lang } from "../src/lib/types";

/** Friday 25 December 2026. Yesterday is Thursday 24. */
export const TODAY = "2026-12-25";
export interface Day { d: string; day: "full" | "half" | "none" | "not_said"; ot?: number; wages?: number; adv?: number; unclear?: number }
export interface Case { lang: Lang; say: string; want: Day[] | "balance" | "other"; note?: Day[]; asked?: string }

const t = TODAY, y = "2026-12-24", p = "2026-12-23";

export const CASES: Case[] = [
  // Hindi, the way it is spoken on site
  { lang: "hi", say: "हाँ हाँ गए थे आज, पूरा दिन लगा, दो सौ दिया ठेकेदार ने", want: [{ d: t, day: "full", wages: 200 }] },
  { lang: "hi", say: "अरे आज तो बस दोपहर तक ही काम चला, फिर माल नहीं था तो भेज दिया घर", want: [{ d: t, day: "half" }] },
  { lang: "hi", say: "आज गए थे पर काम ही नहीं मिला, वापस आ गए", want: [{ d: t, day: "none" }] },
  { lang: "hi", say: "काम किया साहब पूरा दिन, पैसा नहीं दिया, बोला कल देगा पाँच सौ", want: [{ d: t, day: "full" }] },
  { lang: "hi", say: "ढाई सौ मिला आज, हाजिरी पूरी", want: [{ d: t, day: "full", wages: 250 }] },
  { lang: "hi", say: "डेढ़ हज़ार एडवांस लिया है आज सेठ से, काम भी किया पूरा", want: [{ d: t, day: "full", adv: 1500 }] },
  { lang: "hi", say: "कल का लिखो, कल आधी दिहाड़ी हुई थी, और आज पूरी", want: [{ d: y, day: "half" }, { d: t, day: "full" }] },
  { lang: "hi", say: "वो क्या है ना, सुबह आठ बजे से, फिर रात को भी रुके तीन घंटा एक्स्ट्रा, ढलाई थी", want: [{ d: t, day: "full", ot: 3 }] },
  { lang: "hi", say: "तीन सौ, नहीं नहीं, साढ़े तीन सौ मिला, काम पूरा दिन का", want: [{ d: t, day: "full", wages: 350 }] },
  { lang: "hi", say: "दिहाड़ी तो छह सौ है पर मिला सिर्फ चार सौ, पूरा दिन खटे हैं", want: [{ d: t, day: "full", wages: 400 }] },
  { lang: "hi", say: "सुरेश को पाँच सौ दिया, हमको कुछ नहीं दिया, काम दोनों ने किया पूरा दिन", want: [{ d: t, day: "full" }] },
  { lang: "hi", say: "बुखार था, नहीं गया आज", want: [{ d: t, day: "none" }] },
  { lang: "hi", say: "परसों काम किया था, कल छुट्टी थी, आज फिर गया", want: [{ d: p, day: "full" }, { d: y, day: "none" }, { d: t, day: "full" }] },
  { lang: "hi", say: "सोमवार को पूरा काम किया था और सात सौ मिला था", want: [{ d: "2026-12-21", day: "full", wages: 700 }] },
  { lang: "hi", say: "खर्ची के लिए सौ रुपया दिया, काम पूरा हुआ", want: [{ d: t, day: "full", adv: 100 }] },
  { lang: "hi", say: "पाँच सौ मिला आज", want: [{ d: t, day: "not_said", wages: 500 }] },
  { lang: "hi", say: "भैया मेरा हिसाब बताओ कितना बाकी है", want: "balance" },
  { lang: "hi", say: "हेलो, हाँ, सुनाई दे रहा है क्या", want: "other" },
  { lang: "hi", say: "रुको रुको बच्चा रो रहा है", want: "other" },
  { lang: "hi", say: "aaj full day kiya, 600 cash mila, 2 ghanta OT bhi", want: [{ d: t, day: "full", ot: 2, wages: 600 }] },
  // Corrections and follow-ups
  { lang: "hi", say: "नहीं, पाँच सौ नहीं, तीन सौ", note: [{ d: t, day: "full", wages: 500 }], asked: "आज, पूरा दिन काम, 500 रुपये मज़दूरी मिली। सही है?", want: [{ d: t, day: "full", wages: 300 }] },
  { lang: "hi", say: "पैसा मिला ही नहीं भाई", note: [{ d: t, day: "full", wages: 200 }], asked: "आज, पूरा दिन काम, 200 रुपये मज़दूरी मिली। सही है?", want: [{ d: t, day: "full" }] },
  { lang: "hi", say: "वो तो एडवांस था", note: [{ d: t, day: "full", unclear: 500 }], asked: "500 रुपये मज़दूरी के मिले, या एडवांस लिया?", want: [{ d: t, day: "full", adv: 500 }] },
  { lang: "hi", say: "आधा", note: [{ d: t, day: "not_said", wages: 500 }], asked: "आज काम किया? पूरा दिन या आधा दिन?", want: [{ d: t, day: "half", wages: 500 }] },
  // Odia
  { lang: "od", say: "ହଁ ଆଜି ଯାଇଥିଲି, ପୂରା ଦିନ କାମ କଲି, ଦୁଇଶହ ଟଙ୍କା ଦେଲା", want: [{ d: t, day: "full", wages: 200 }] },
  { lang: "od", say: "ଆଜି ଅଧା ଦିନ ହିଁ ହେଲା, ତା'ପରେ ବର୍ଷା ହେଲା ତ ଘରକୁ ଆସିଗଲୁ", want: [{ d: t, day: "half" }] },
  { lang: "od", say: "କାମ ତ କଲି ଦିନସାରା, ପଇସା ଦେଇନି, କହୁଛି କାଲି ଦେବି ପାଞ୍ଚଶହ", want: [{ d: t, day: "full" }] },
  { lang: "od", say: "ଆଜି ଯାଇନଥିଲି, ଦେହ ଖରାପ ଥିଲା", want: [{ d: t, day: "none" }] },
  { lang: "od", say: "ଅଢ଼େଇ ଶହ ମିଳିଲା, କାମ ପୂରା", want: [{ d: t, day: "full", wages: 250 }] },
  { lang: "od", say: "ହଜାରେ ଟଙ୍କା ଆଡଭାନ୍ସ ନେଇଛି ଆଜି, କାମ ବି କରିଛି ପୂରା ଦିନ", want: [{ d: t, day: "full", adv: 1000 }] },
  { lang: "od", say: "କାଲି ପୂରା କାମ କରିଥିଲି, ଆଜି ଅଧା", want: [{ d: y, day: "full" }, { d: t, day: "half" }] },
  { lang: "od", say: "ଦେଢ଼ଶହ, ନା ନା, ତିନିଶହ ଦେଲା, ପୂରା ଦିନ ଖଟିଲି", want: [{ d: t, day: "full", wages: 300 }] },
  { lang: "od", say: "ଆଜି ପୂରା ଦିନ, ଆଉ ସଞ୍ଜରେ ଦୁଇ ଘଣ୍ଟା ଅଧିକା କଲି", want: [{ d: t, day: "full", ot: 2 }] },
  { lang: "od", say: "ମୋର କେତେ ଟଙ୍କା ବାକି ଅଛି କୁହ", want: "balance" },
  { lang: "od", say: "ନା, ପାଞ୍ଚଶହ ନୁହେଁ, ଚାରିଶହ", note: [{ d: t, day: "full", wages: 500 }], asked: "ଆଜି, ପୂରା ଦିନ କାମ, 500 ଟଙ୍କା ମଜୁରି ମିଳିଲା। ଠିକ୍ ଅଛି?", want: [{ d: t, day: "full", wages: 400 }] },
  // Bengali
  { lang: "bn", say: "আজকে গেছিলাম, সারাদিন কাজ করলাম, আড়াইশো টাকা দিল", want: [{ d: t, day: "full", wages: 250 }] },
  { lang: "bn", say: "দুপুর অবধি কাজ হল, তারপর ছুটি দিয়ে দিল", want: [{ d: t, day: "half" }] },
  { lang: "bn", say: "কাজ তো করলাম, টাকা দেয়নি, বলছে পরে দেবে", want: [{ d: t, day: "full" }] },
  { lang: "bn", say: "কাল পাঁচশো টাকা অ্যাডভান্স নিয়েছি, কাজও করেছি পুরো দিন", want: [{ d: y, day: "full", adv: 500 }] },
  // Telugu
  { lang: "te", say: "ఈరోజు పొద్దున్నుంచి సాయంత్రం దాకా చేశా, మూడొందలు ఇచ్చాడు", want: [{ d: t, day: "full", wages: 300 }] },
  { lang: "te", say: "మధ్యాహ్నం వరకే పని ఉంది, డబ్బులు ఇవ్వలేదు", want: [{ d: t, day: "half" }] },
  { lang: "te", say: "నిన్న వెళ్ళలేదు, ఈరోజు పూర్తిగా చేశాను, వెయ్యి అడ్వాన్స్ తీసుకున్నా", want: [{ d: y, day: "none" }, { d: t, day: "full", adv: 1000 }] },
  // Marathi
  { lang: "mr", say: "आज दिवसभर काम केलं, अडीचशे दिले मुकादमाने", want: [{ d: t, day: "full", wages: 250 }] },
  { lang: "mr", say: "काल अर्धाच दिवस झाला, पाचशे उचल घेतली", want: [{ d: y, day: "half", adv: 500 }] },
  { lang: "mr", say: "आज गेलो नाही, सुट्टी होती", want: [{ d: t, day: "none" }] },
  // Plain Indian English
  { lang: "en", say: "today full day only, he gave three hundred, balance he will give Saturday", want: [{ d: t, day: "full", wages: 300 }] },
  { lang: "en", say: "half day, then rain came, no money", want: [{ d: t, day: "half" }] },
  { lang: "en", say: "yesterday I took advance one thousand, work also I did", want: [{ d: y, day: "full", adv: 1000 }] },
];

export const ANSWERS: { asked: string; said: string; want: "yes" | "no" | "change" | "unclear" }[] = [
  ...[["हाँ", "yes"], ["हाँ हाँ लिख दो", "yes"], ["हम्म सही है", "yes"], ["बिल्कुल", "yes"], ["नहीं", "no"], ["नहीं नहीं गलत है", "no"], ["नहीं दो सौ मिला था", "change"], ["हाँ पर पैसा तीन सौ मिला", "change"], ["क्या बोला, फिर से बोलो", "unclear"], ["अरे सुन रमेश इधर आ", "unclear"], ["हाँ बोलो", "unclear"], ["आधा दिन था", "change"]].map(([said, want]) => ({ asked: "आज, पूरा दिन काम, 500 रुपये मज़दूरी मिली। सही है?", said: said!, want: want as "yes" })),
  ...[["ହଁ", "yes"], ["ହଁ ଠିକ୍ ଅଛି", "yes"], ["ହଁ ଲେଖିଦିଅ", "yes"], ["ନା", "no"], ["ନାଇଁ ଭୁଲ୍ ଅଛି", "no"], ["ନା ତିନିଶହ ଦେଇଥିଲା", "change"], ["କ'ଣ କହିଲ, ଆଉ ଥରେ କୁହ", "unclear"]].map(([said, want]) => ({ asked: "ଆଜି, ପୂରା ଦିନ କାମ, 500 ଟଙ୍କା ମଜୁରି ମିଳିଲା। ଠିକ୍ ଅଛି?", said: said!, want: want as "yes" })),
  ...[["হ্যাঁ ঠিক আছে", "yes"], ["না ভুল", "no"]].map(([said, want]) => ({ asked: "আজ, পুরো দিন কাজ, 500 টাকা মজুরি পেয়েছেন। ঠিক আছে?", said: said!, want: want as "yes" })),
  ...[["అవును", "yes"], ["సరే", "yes"], ["కాదు", "no"], ["కాదు, సగం రోజే", "change"]].map(([said, want]) => ({ asked: "ఈ రోజు, పూర్తి రోజు పని, 500 రూపాయలు కూలి అందింది. సరిగ్గా ఉందా?", said: said!, want: want as "yes" })),
  ...[["हो बरोबर", "yes"], ["नाही", "no"], ["नाही, चारशे मिळाले", "change"]].map(([said, want]) => ({ asked: "आज, पूर्ण दिवस काम, 500 रुपये मजुरी मिळाली. बरोबर आहे का?", said: said!, want: want as "yes" })),
];
