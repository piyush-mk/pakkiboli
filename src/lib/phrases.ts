import { addDays, weekday } from "./dates";
import type { Balance, DraftEntry, Lang } from "./types";

interface Phrases {
  locale: string;
  today: string;
  yesterday: string;
  day: Record<"full" | "half" | "none", string>;
  overtime: (hours: string) => string;
  paid: (rs: string) => string;
  advance: (rs: string) => string;
  changes: string;
  isRight: string;
  askDay: (when: string) => string;
  askKind: (rs: string) => string;
  askAmount: string;
  askMore: (old: string, now: string) => string;
  notHeard: string;
  example: string;
  yesOrNo: string;
  askChange: string;
  saved: string;
  dropped: string;
  balance: (days: string, earned: string, got: string, due: string) => string;
  overpaid: (days: string, earned: string, got: string, extra: string) => string;
}

export const PHRASES: Record<Lang, Phrases> = {
  hi: {
    locale: "hi-IN", today: "आज", yesterday: "कल",
    day: { full: "पूरा दिन काम", half: "आधा दिन काम", none: "काम नहीं किया" },
    overtime: (h) => `${h} घंटे ओवरटाइम`, paid: (r) => `${r} रुपये मज़दूरी मिली`, advance: (r) => `${r} रुपये एडवांस लिया`,
    changes: "पहले जो लिखा था, वो बदलेगा।", isRight: "सही है?",
    askDay: (w) => `${w} काम किया? पूरा दिन या आधा दिन?`,
    askKind: (r) => `${r} रुपये मज़दूरी के मिले, या एडवांस लिया?`,
    askAmount: "कितने रुपये मिले?",
    askMore: (o, n) => `${o} रुपये पहले से लिखे हैं। ये ${n} रुपये उसके अलावा मिले, या कुल ${n} रुपये ही मिले?`,
    notHeard: "आवाज़ साफ़ नहीं आई। एक बार फिर बोलिए।",
    example: "बताइए, काम किया या नहीं, और पैसे मिले या नहीं। जैसे, आज पूरा दिन काम किया, दो सौ रुपये मिले।",
    yesOrNo: "सही है तो हाँ बोलिए। गलत है तो बताइए क्या बदलना है।",
    askChange: "क्या बदलना है?", saved: "लिख लिया।", dropped: "ठीक है, नहीं लिखा।",
    balance: (d, e, g, u) => `${d} दिन काम हुआ। ${e} रुपये बने, ${g} रुपये मिल चुके। ${u} रुपये बाकी हैं।`,
    overpaid: (d, e, g, x) => `${d} दिन काम हुआ। ${e} रुपये बने, ${g} रुपये मिल चुके। ${x} रुपये ज़्यादा मिले हैं।`,
  },
  od: {
    locale: "or-IN", today: "ଆଜି", yesterday: "ଗତକାଲି",
    day: { full: "ପୂରା ଦିନ କାମ", half: "ଅଧା ଦିନ କାମ", none: "କାମ କରିନାହାନ୍ତି" },
    overtime: (h) => `${h} ଘଣ୍ଟା ଓଭରଟାଇମ`, paid: (r) => `${r} ଟଙ୍କା ମଜୁରି ମିଳିଲା`, advance: (r) => `${r} ଟଙ୍କା ଆଡଭାନ୍ସ ନେଲେ`,
    changes: "ଆଗରୁ ଯାହା ଲେଖା ଥିଲା, ତାହା ବଦଳିବ।", isRight: "ଠିକ୍ ଅଛି?",
    askDay: (w) => `${w} କାମ କଲେ? ପୂରା ଦିନ ନା ଅଧା ଦିନ?`,
    askKind: (r) => `${r} ଟଙ୍କା ମଜୁରି ମିଳିଲା, ନା ଆଡଭାନ୍ସ ନେଲେ?`,
    askAmount: "କେତେ ଟଙ୍କା ମିଳିଲା?",
    askMore: (o, n) => `${o} ଟଙ୍କା ଆଗରୁ ଲେଖା ଅଛି। ଏହି ${n} ଟଙ୍କା ତା ଛଡ଼ା ମିଳିଲା, ନା ମୋଟ ${n} ଟଙ୍କା ମିଳିଲା?`,
    notHeard: "କଥା ସ୍ପଷ୍ଟ ଶୁଭିଲା ନାହିଁ। ଆଉ ଥରେ କୁହନ୍ତୁ।",
    example: "କୁହନ୍ତୁ, କାମ କଲେ କି ନାହିଁ, ଆଉ ପଇସା ମିଳିଲା କି ନାହିଁ। ଯେମିତି, ଆଜି ପୂରା ଦିନ କାମ କଲି, ଦୁଇ ଶହ ଟଙ୍କା ମିଳିଲା।",
    yesOrNo: "ଠିକ୍ ଥିଲେ ହଁ କୁହନ୍ତୁ। ଭୁଲ୍ ଥିଲେ କ'ଣ ବଦଳିବ କୁହନ୍ତୁ।",
    askChange: "କ'ଣ ବଦଳିବ?", saved: "ଲେଖିଦେଲି।", dropped: "ଠିକ୍ ଅଛି, ଲେଖିଲି ନାହିଁ।",
    balance: (d, e, g, u) => `${d} ଦିନ କାମ ହେଲା। ${e} ଟଙ୍କା ହେଲା, ${g} ଟଙ୍କା ମିଳିସାରିଛି। ${u} ଟଙ୍କା ବାକି ଅଛି।`,
    overpaid: (d, e, g, x) => `${d} ଦିନ କାମ ହେଲା। ${e} ଟଙ୍କା ହେଲା, ${g} ଟଙ୍କା ମିଳିସାରିଛି। ${x} ଟଙ୍କା ଅଧିକ ମିଳିଛି।`,
  },
  bn: {
    locale: "bn-IN", today: "আজ", yesterday: "গতকাল",
    day: { full: "পুরো দিন কাজ", half: "আধা দিন কাজ", none: "কাজ করেননি" },
    overtime: (h) => `${h} ঘণ্টা ওভারটাইম`, paid: (r) => `${r} টাকা মজুরি পেয়েছেন`, advance: (r) => `${r} টাকা অ্যাডভান্স নিয়েছেন`,
    changes: "আগে যা লেখা ছিল, তা বদলে যাবে।", isRight: "ঠিক আছে?",
    askDay: (w) => `${w} কাজ করেছেন? পুরো দিন, না আধা দিন?`,
    askKind: (r) => `${r} টাকা মজুরি পেয়েছেন, না অ্যাডভান্স নিয়েছেন?`,
    askAmount: "কত টাকা পেয়েছেন?",
    askMore: (o, n) => `${o} টাকা আগেই লেখা আছে। এই ${n} টাকা কি তার ওপর আরও পেয়েছেন, না মোট ${n} টাকা পেয়েছেন?`,
    notHeard: "কথা পরিষ্কার শোনা যায়নি। আর একবার বলুন।",
    example: "বলুন, কাজ করেছেন কি না, আর টাকা পেয়েছেন কি না। যেমন, আজ পুরো দিন কাজ করেছি, দুশো টাকা পেয়েছি।",
    yesOrNo: "ঠিক থাকলে হ্যাঁ বলুন। ভুল থাকলে বলুন কী বদলাতে হবে।",
    askChange: "কী বদলাতে হবে?", saved: "লিখে নিয়েছি।", dropped: "ঠিক আছে, লিখিনি।",
    balance: (d, e, g, u) => `${d} দিন কাজ হয়েছে। ${e} টাকা হয়েছে, ${g} টাকা পেয়ে গেছেন। ${u} টাকা বাকি আছে।`,
    overpaid: (d, e, g, x) => `${d} দিন কাজ হয়েছে। ${e} টাকা হয়েছে, ${g} টাকা পেয়ে গেছেন। ${x} টাকা বেশি পেয়েছেন।`,
  },
  te: {
    locale: "te-IN", today: "ఈ రోజు", yesterday: "నిన్న",
    day: { full: "పూర్తి రోజు పని", half: "సగం రోజు పని", none: "పని చేయలేదు" },
    overtime: (h) => `${h} గంటలు ఓవర్‌టైమ్`, paid: (r) => `${r} రూపాయలు కూలి అందింది`, advance: (r) => `${r} రూపాయలు అడ్వాన్స్ తీసుకున్నారు`,
    changes: "ముందు రాసింది మారుతుంది.", isRight: "సరిగ్గా ఉందా?",
    askDay: (w) => `${w} పని చేశారా? పూర్తి రోజా, సగం రోజా?`,
    askKind: (r) => `${r} రూపాయలు కూలిగా వచ్చాయా, అడ్వాన్స్ తీసుకున్నారా?`,
    askAmount: "ఎన్ని రూపాయలు వచ్చాయి?",
    askMore: (o, n) => `${o} రూపాయలు ముందే రాసి ఉన్నాయి. ఈ ${n} రూపాయలు అదనంగా వచ్చాయా, లేక మొత్తం ${n} రూపాయలే వచ్చాయా?`,
    notHeard: "మాట స్పష్టంగా వినపడలేదు. మళ్ళీ చెప్పండి.",
    example: "పని చేశారా లేదా, డబ్బులు వచ్చాయా లేదా చెప్పండి. ఉదాహరణకి, ఈ రోజు పూర్తి రోజు పని చేశాను, రెండు వందలు వచ్చాయి.",
    yesOrNo: "సరిగ్గా ఉంటే అవును అనండి. తప్పుంటే ఏం మార్చాలో చెప్పండి.",
    askChange: "ఏం మార్చాలి?", saved: "రాసుకున్నాను.", dropped: "సరే, రాయలేదు.",
    balance: (d, e, g, u) => `${d} రోజులు పని అయింది. ${e} రూపాయలు అయ్యాయి, ${g} రూపాయలు అందాయి. ఇంకా ${u} రూపాయలు రావాలి.`,
    overpaid: (d, e, g, x) => `${d} రోజులు పని అయింది. ${e} రూపాయలు అయ్యాయి, ${g} రూపాయలు అందాయి. ${x} రూపాయలు ఎక్కువ అందాయి.`,
  },
  mr: {
    locale: "mr-IN", today: "आज", yesterday: "काल",
    day: { full: "पूर्ण दिवस काम", half: "अर्धा दिवस काम", none: "काम केलं नाही" },
    overtime: (h) => `${h} तास ओव्हरटाइम`, paid: (r) => `${r} रुपये मजुरी मिळाली`, advance: (r) => `${r} रुपये उचल घेतली`,
    changes: "आधी लिहिलेलं बदलेल.", isRight: "बरोबर आहे का?",
    askDay: (w) => `${w} काम केलं का? पूर्ण दिवस की अर्धा दिवस?`,
    askKind: (r) => `${r} रुपये मजुरी मिळाली, की उचल घेतली?`,
    askAmount: "किती रुपये मिळाले?",
    askMore: (o, n) => `${o} रुपये आधीच लिहिले आहेत. हे ${n} रुपये आणखी मिळाले, की एकूण ${n} रुपयेच मिळाले?`,
    notHeard: "आवाज नीट आला नाही. पुन्हा एकदा बोला.",
    example: "सांगा, काम केलं की नाही, आणि पैसे मिळाले की नाही. जसं, आज पूर्ण दिवस काम केलं, दोनशे रुपये मिळाले.",
    yesOrNo: "बरोबर असेल तर हो म्हणा. चूक असेल तर काय बदलायचं ते सांगा.",
    askChange: "काय बदलायचं?", saved: "लिहून घेतलं.", dropped: "ठीक आहे, लिहिलं नाही.",
    balance: (d, e, g, u) => `${d} दिवस काम झालं. ${e} रुपये झाले, ${g} रुपये मिळाले. ${u} रुपये बाकी आहेत.`,
    overpaid: (d, e, g, x) => `${d} दिवस काम झालं. ${e} रुपये झाले, ${g} रुपये मिळाले. ${x} रुपये जास्त मिळाले आहेत.`,
  },
  en: {
    locale: "en-IN", today: "Today", yesterday: "Yesterday",
    day: { full: "full day of work", half: "half day of work", none: "no work" },
    overtime: (h) => `${h} hours overtime`, paid: (r) => `${r} rupees wages received`, advance: (r) => `${r} rupees advance taken`,
    changes: "This replaces what was written before.", isRight: "Is this right?",
    askDay: (w) => `${w}, did you work? Full day or half day?`,
    askKind: (r) => `Was the ${r} rupees your wages, or an advance?`,
    askAmount: "How many rupees did you get?",
    askMore: (o, n) => `${o} rupees is already written. Did you get ${n} rupees more, or ${n} rupees in total?`,
    notHeard: "I couldn't hear that clearly. Please say it again.",
    example: "Tell me if you worked and if you got paid. For example: worked full day today, got two hundred rupees.",
    yesOrNo: "If it's right, say yes. If not, tell me what to change.",
    askChange: "What should I change?", saved: "Written down.", dropped: "Okay, I didn't write it.",
    balance: (d, e, g, u) => `${d} days worked. ${e} rupees earned, ${g} rupees received. ${u} rupees still due.`,
    overpaid: (d, e, g, x) => `${d} days worked. ${e} rupees earned, ${g} rupees received. That is ${x} rupees extra.`,
  },
};

const num = (n: number) => String(Math.round(n * 100) / 100);
export const rupees = (paise: number) => num(paise / 100);

export function dayName(date: string, today: string, lang: Lang): string {
  const p = PHRASES[lang];
  if (date === today) return p.today;
  if (date === addDays(today, -1)) return p.yesterday;
  return weekday(date, p.locale);
}

const stop = (lang: Lang) => (lang === "te" || lang === "mr" || lang === "en" ? ". " : "। ");

export function readBack(entries: DraftEntry[], today: string, lang: Lang, replacing: boolean): string {
  const p = PHRASES[lang];
  const parts = entries.map((e) => {
    const facts = [p.day[e.day ?? "none"]];
    if (e.overtimeHours) facts.push(p.overtime(num(e.overtimeHours)));
    if (e.paidPaise) facts.push(p.paid(rupees(e.paidPaise)));
    if (e.advancePaise) facts.push(p.advance(rupees(e.advancePaise)));
    return `${dayName(e.date, today, lang)}, ${facts.join(", ")}`;
  });
  return `${replacing ? `${p.changes} ` : ""}${parts.join(stop(lang))}${stop(lang)}${p.isRight}`;
}

export function sayBalance(b: Balance, lang: Lang): string {
  const p = PHRASES[lang];
  const got = rupees(b.paidPaise + b.advancePaise);
  return b.duePaise >= 0
    ? p.balance(num(b.daysWorked), rupees(b.earnedPaise), got, rupees(b.duePaise))
    : p.overpaid(num(b.daysWorked), rupees(b.earnedPaise), got, rupees(-b.duePaise));
}
