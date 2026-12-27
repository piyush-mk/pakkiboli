import { addDays, formatDate, weekday } from "./dates";
import type { Unpaid } from "./pay";
import type { Balance, DayType, DraftEntry, Lang } from "./types";

interface Phrases {
  locale: string;
  today: string;
  yesterday: string;
  day: Record<Exclude<DayType, "unsaid">, string>;
  overtime: (hours: string) => string;
  paid: (rs: string) => string;
  advance: (rs: string) => string;
  changes: string;
  isRight: string;
  askDay: (when: string) => string;
  askKind: (rs: string) => string;
  askAmount: string;
  askMore: (old: string, now: string) => string;
  oldDue: (rs: string) => string;
  oldTaken: (rs: string) => string;
  dayLeft: (when: string, rs: string) => string;
  oldLeft: (rs: string) => string;
  moreDays: (n: number) => string;
  allPaid: string;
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
    oldDue: (r) => `पहले के ${r} रुपये बाकी थे।`, oldTaken: (r) => `पहले ${r} रुपये ज़्यादा लिए थे।`,
    dayLeft: (w, r) => `${w} के ${r} रुपये बाकी हैं`, oldLeft: (r) => `पहले के ${r} रुपये बाकी हैं`, moreDays: (n) => `और ${n} दिन के भी बाकी हैं`, allPaid: "हर दिन का पैसा मिल चुका है।",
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
    oldDue: (r) => `ଆଗର ${r} ଟଙ୍କା ବାକି ଥିଲା।`, oldTaken: (r) => `ଆଗରୁ ${r} ଟଙ୍କା ଅଧିକ ନେଇଥିଲେ।`,
    dayLeft: (w, r) => `${w}: ${r} ଟଙ୍କା ବାକି ଅଛି`, oldLeft: (r) => `ଆଗର ${r} ଟଙ୍କା ବାକି ଅଛି`, moreDays: (n) => `ଆଉ ${n} ଦିନର ମଧ୍ୟ ବାକି ଅଛି`, allPaid: "ସବୁ ଦିନର ଟଙ୍କା ମିଳିସାରିଛି।",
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
    oldDue: (r) => `আগের ${r} টাকা বাকি ছিল।`, oldTaken: (r) => `আগে ${r} টাকা বেশি নিয়েছিলেন।`,
    dayLeft: (w, r) => `${w}: ${r} টাকা বাকি আছে`, oldLeft: (r) => `আগের ${r} টাকা বাকি আছে`, moreDays: (n) => `আরও ${n} দিনের টাকাও বাকি আছে`, allPaid: "সব দিনের টাকা পেয়ে গেছেন।",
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
    oldDue: (r) => `ముందు నుంచి ${r} రూపాయలు రావాల్సి ఉన్నాయి.`, oldTaken: (r) => `ముందు ${r} రూపాయలు ఎక్కువ తీసుకున్నారు.`,
    dayLeft: (w, r) => `${w}: ${r} రూపాయలు రావాలి`, oldLeft: (r) => `ముందువి ${r} రూపాయలు రావాలి`, moreDays: (n) => `ఇంకా ${n} రోజుల డబ్బు కూడా రావాలి`, allPaid: "అన్ని రోజుల డబ్బు అందింది.",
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
    oldDue: (r) => `आधीचे ${r} रुपये बाकी होते.`, oldTaken: (r) => `आधी ${r} रुपये जास्त घेतले होते.`,
    dayLeft: (w, r) => `${w}: ${r} रुपये बाकी आहेत`, oldLeft: (r) => `आधीचे ${r} रुपये बाकी आहेत`, moreDays: (n) => `आणखी ${n} दिवसांचेही बाकी आहेत`, allPaid: "सगळ्या दिवसांचे पैसे मिळाले आहेत.",
    notHeard: "आवाज नीट आला नाही. पुन्हा एकदा बोला.",
    example: "सांगा, काम केलं की नाही, आणि पैसे मिळाले की नाही. जसं, आज पूर्ण दिवस काम केलं, दोनशे रुपये मिळाले.",
    yesOrNo: "बरोबर असेल तर हो म्हणा. चूक असेल तर काय बदलायचं ते सांगा.",
    askChange: "काय बदलायचं?", saved: "लिहून घेतलं.", dropped: "ठीक आहे, लिहिलं नाही.",
    balance: (d, e, g, u) => `${d} दिवस काम झालं. ${e} रुपये झाले, ${g} रुपये मिळाले. ${u} रुपये बाकी आहेत.`,
    overpaid: (d, e, g, x) => `${d} दिवस काम झालं. ${e} रुपये झाले, ${g} रुपये मिळाले. ${x} रुपये जास्त मिळाले आहेत.`,
  },
  ta: {
    locale: "ta-IN", today: "இன்று", yesterday: "நேற்று",
    day: { full: "முழு நாள் வேலை", half: "அரை நாள் வேலை", none: "வேலை இல்லை" },
    overtime: (h) => `${h} மணி நேரம் ஓவர்டைம்`, paid: (r) => `${r} ரூபாய் கூலி கிடைத்தது`, advance: (r) => `${r} ரூபாய் அட்வான்ஸ் வாங்கினீர்கள்`,
    changes: "முன்பு எழுதியது மாறும்.", isRight: "சரியா?",
    askDay: (w) => `${w} வேலை செய்தீர்களா? முழு நாளா, அரை நாளா?`,
    askKind: (r) => `${r} ரூபாய் கூலியாகக் கிடைத்ததா, அட்வான்ஸ் வாங்கினீர்களா?`,
    askAmount: "எத்தனை ரூபாய் கிடைத்தது?",
    askMore: (o, n) => `${o} ரூபாய் ஏற்கனவே எழுதியிருக்கிறது. இந்த ${n} ரூபாய் கூடுதலாகக் கிடைத்ததா, இல்லை மொத்தமே ${n} ரூபாயா?`,
    oldDue: (r) => `முன்பிருந்தே ${r} ரூபாய் பாக்கி இருந்தது.`, oldTaken: (r) => `முன்பே ${r} ரூபாய் அதிகமாக வாங்கியிருந்தீர்கள்.`,
    dayLeft: (w, r) => `${w}: ${r} ரூபாய் பாக்கி`, oldLeft: (r) => `முந்தைய பாக்கி ${r} ரூபாய்`, moreDays: (n) => `இன்னும் ${n} நாட்களுக்கும் பாக்கி இருக்கிறது`, allPaid: "எல்லா நாட்களுக்கும் பணம் கிடைத்துவிட்டது.",
    notHeard: "குரல் சரியாகக் கேட்கவில்லை. மறுபடியும் சொல்லுங்கள்.",
    example: "வேலை செய்தீர்களா, பணம் கிடைத்ததா என்று சொல்லுங்கள். உதாரணமாக, இன்று முழு நாள் வேலை செய்தேன், இருநூறு ரூபாய் கிடைத்தது.",
    yesOrNo: "சரி என்றால் ஆமாம் என்று சொல்லுங்கள். தவறு என்றால் எதை மாற்ற வேண்டும் என்று சொல்லுங்கள்.",
    askChange: "எதை மாற்ற வேண்டும்?", saved: "எழுதிவிட்டேன்.", dropped: "சரி, எழுதவில்லை.",
    balance: (d, e, g, u) => `${d} நாள் வேலை. ${e} ரூபாய் சம்பாதித்தீர்கள், ${g} ரூபாய் கிடைத்தது. ${u} ரூபாய் பாக்கி.`,
    overpaid: (d, e, g, x) => `${d} நாள் வேலை. ${e} ரூபாய் சம்பாதித்தீர்கள், ${g} ரூபாய் கிடைத்தது. ${x} ரூபாய் அதிகமாகக் கிடைத்திருக்கிறது.`,
  },
  kn: {
    locale: "kn-IN", today: "ಇವತ್ತು", yesterday: "ನಿನ್ನೆ",
    day: { full: "ಪೂರ್ತಿ ದಿನ ಕೆಲಸ", half: "ಅರ್ಧ ದಿನ ಕೆಲಸ", none: "ಕೆಲಸ ಮಾಡಿಲ್ಲ" },
    overtime: (h) => `${h} ಗಂಟೆ ಓವರ್‌ಟೈಮ್`, paid: (r) => `${r} ರೂಪಾಯಿ ಕೂಲಿ ಸಿಕ್ಕಿತು`, advance: (r) => `${r} ರೂಪಾಯಿ ಅಡ್ವಾನ್ಸ್ ತಗೊಂಡಿದ್ದೀರಿ`,
    changes: "ಮೊದಲು ಬರೆದದ್ದು ಬದಲಾಗುತ್ತದೆ.", isRight: "ಸರಿಯಾ?",
    askDay: (w) => `${w} ಕೆಲಸ ಮಾಡಿದ್ರಾ? ಪೂರ್ತಿ ದಿನಾನಾ, ಅರ್ಧ ದಿನಾನಾ?`,
    askKind: (r) => `${r} ರೂಪಾಯಿ ಕೂಲಿಯಾಗಿ ಸಿಕ್ಕಿತಾ, ಅಡ್ವಾನ್ಸ್ ತಗೊಂಡ್ರಾ?`,
    askAmount: "ಎಷ್ಟು ರೂಪಾಯಿ ಸಿಕ್ಕಿತು?",
    askMore: (o, n) => `${o} ರೂಪಾಯಿ ಈಗಾಗಲೇ ಬರೆದಿದೆ. ಈ ${n} ರೂಪಾಯಿ ಹೆಚ್ಚುವರಿಯಾಗಿ ಸಿಕ್ಕಿತಾ, ಅಥವಾ ಒಟ್ಟು ${n} ರೂಪಾಯಿನಾ?`,
    oldDue: (r) => `ಮೊದಲಿನಿಂದ ${r} ರೂಪಾಯಿ ಬಾಕಿ ಇತ್ತು.`, oldTaken: (r) => `ಮೊದಲೇ ${r} ರೂಪಾಯಿ ಹೆಚ್ಚು ತಗೊಂಡಿದ್ರಿ.`,
    dayLeft: (w, r) => `${w}: ${r} ರೂಪಾಯಿ ಬಾಕಿ`, oldLeft: (r) => `ಮೊದಲಿನ ಬಾಕಿ ${r} ರೂಪಾಯಿ`, moreDays: (n) => `ಇನ್ನೂ ${n} ದಿನಗಳದ್ದೂ ಬಾಕಿ ಇದೆ`, allPaid: "ಎಲ್ಲಾ ದಿನಗಳ ಹಣ ಸಿಕ್ಕಿದೆ.",
    notHeard: "ಮಾತು ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ.",
    example: "ಕೆಲಸ ಮಾಡಿದ್ರಾ, ಹಣ ಸಿಕ್ಕಿತಾ ಅಂತ ಹೇಳಿ. ಉದಾಹರಣೆಗೆ, ಇವತ್ತು ಪೂರ್ತಿ ದಿನ ಕೆಲಸ ಮಾಡಿದೆ, ಇನ್ನೂರು ರೂಪಾಯಿ ಸಿಕ್ಕಿತು.",
    yesOrNo: "ಸರಿ ಇದ್ದರೆ ಹೌದು ಅನ್ನಿ. ತಪ್ಪಿದ್ದರೆ ಏನು ಬದಲಾಯಿಸಬೇಕು ಹೇಳಿ.",
    askChange: "ಏನು ಬದಲಾಯಿಸಬೇಕು?", saved: "ಬರೆದುಕೊಂಡೆ.", dropped: "ಸರಿ, ಬರೆದಿಲ್ಲ.",
    balance: (d, e, g, u) => `${d} ದಿನ ಕೆಲಸ ಆಗಿದೆ. ${e} ರೂಪಾಯಿ ಆಗಿದೆ, ${g} ರೂಪಾಯಿ ಸಿಕ್ಕಿದೆ. ${u} ರೂಪಾಯಿ ಬಾಕಿ ಇದೆ.`,
    overpaid: (d, e, g, x) => `${d} ದಿನ ಕೆಲಸ ಆಗಿದೆ. ${e} ರೂಪಾಯಿ ಆಗಿದೆ, ${g} ರೂಪಾಯಿ ಸಿಕ್ಕಿದೆ. ${x} ರೂಪಾಯಿ ಹೆಚ್ಚು ಸಿಕ್ಕಿದೆ.`,
  },
  ml: {
    locale: "ml-IN", today: "ഇന്ന്", yesterday: "ഇന്നലെ",
    day: { full: "മുഴുവൻ ദിവസം പണി", half: "അര ദിവസം പണി", none: "പണി ഇല്ല" },
    overtime: (h) => `${h} മണിക്കൂർ ഓവർടൈം`, paid: (r) => `${r} രൂപ കൂലി കിട്ടി`, advance: (r) => `${r} രൂപ അഡ്വാൻസ് വാങ്ങി`,
    changes: "നേരത്തെ എഴുതിയത് മാറും.", isRight: "ശരിയാണോ?",
    askDay: (w) => `${w} പണി ചെയ്തോ? മുഴുവൻ ദിവസമോ, അര ദിവസമോ?`,
    askKind: (r) => `${r} രൂപ കൂലിയായി കിട്ടിയതാണോ, അഡ്വാൻസ് വാങ്ങിയതാണോ?`,
    askAmount: "എത്ര രൂപ കിട്ടി?",
    askMore: (o, n) => `${o} രൂപ നേരത്തെ എഴുതിയിട്ടുണ്ട്. ഈ ${n} രൂപ അതിനു പുറമെ കിട്ടിയതാണോ, അതോ ആകെ ${n} രൂപയാണോ?`,
    oldDue: (r) => `പഴയ ബാക്കി ${r} രൂപ ഉണ്ടായിരുന്നു.`, oldTaken: (r) => `നേരത്തെ ${r} രൂപ കൂടുതൽ വാങ്ങിയിരുന്നു.`,
    dayLeft: (w, r) => `${w}: ${r} രൂപ ബാക്കി`, oldLeft: (r) => `പഴയ ബാക്കി ${r} രൂപ`, moreDays: (n) => `ഇനിയും ${n} ദിവസത്തെ ബാക്കിയുണ്ട്`, allPaid: "എല്ലാ ദിവസത്തെയും പണം കിട്ടി.",
    notHeard: "ശബ്ദം വ്യക്തമായി കേട്ടില്ല. ഒന്നുകൂടി പറയൂ.",
    example: "പണി ചെയ്തോ, പണം കിട്ടിയോ എന്ന് പറയൂ. ഉദാഹരണത്തിന്, ഇന്ന് മുഴുവൻ ദിവസം പണി ചെയ്തു, ഇരുനൂറ് രൂപ കിട്ടി.",
    yesOrNo: "ശരിയാണെങ്കിൽ അതെ എന്ന് പറയൂ. തെറ്റാണെങ്കിൽ എന്താണ് മാറ്റേണ്ടതെന്ന് പറയൂ.",
    askChange: "എന്താണ് മാറ്റേണ്ടത്?", saved: "എഴുതി.", dropped: "ശരി, എഴുതിയില്ല.",
    balance: (d, e, g, u) => `${d} ദിവസം പണി ചെയ്തു. ${e} രൂപയായി, ${g} രൂപ കിട്ടി. ${u} രൂപ ബാക്കിയുണ്ട്.`,
    overpaid: (d, e, g, x) => `${d} ദിവസം പണി ചെയ്തു. ${e} രൂപയായി, ${g} രൂപ കിട്ടി. ${x} രൂപ കൂടുതൽ കിട്ടി.`,
  },
  gu: {
    locale: "gu-IN", today: "આજે", yesterday: "ગઈકાલે",
    day: { full: "આખો દિવસ કામ", half: "અડધો દિવસ કામ", none: "કામ નથી કર્યું" },
    overtime: (h) => `${h} કલાક ઓવરટાઇમ`, paid: (r) => `${r} રૂપિયા મજૂરી મળી`, advance: (r) => `${r} રૂપિયા એડવાન્સ લીધા`,
    changes: "પહેલાં જે લખ્યું હતું તે બદલાશે.", isRight: "બરાબર છે?",
    askDay: (w) => `${w} કામ કર્યું? આખો દિવસ કે અડધો દિવસ?`,
    askKind: (r) => `${r} રૂપિયા મજૂરીના મળ્યા, કે એડવાન્સ લીધા?`,
    askAmount: "કેટલા રૂપિયા મળ્યા?",
    askMore: (o, n) => `${o} રૂપિયા પહેલેથી લખ્યા છે. આ ${n} રૂપિયા તે સિવાયના મળ્યા, કે કુલ ${n} રૂપિયા જ મળ્યા?`,
    oldDue: (r) => `પહેલાંના ${r} રૂપિયા બાકી હતા.`, oldTaken: (r) => `પહેલાં ${r} રૂપિયા વધારે લીધા હતા.`,
    dayLeft: (w, r) => `${w}: ${r} રૂપિયા બાકી છે`, oldLeft: (r) => `પહેલાંના ${r} રૂપિયા બાકી છે`, moreDays: (n) => `બીજા ${n} દિવસના પણ બાકી છે`, allPaid: "બધા દિવસના પૈસા મળી ગયા છે.",
    notHeard: "અવાજ બરાબર સંભળાયો નહીં. ફરી એક વાર બોલો.",
    example: "કહો, કામ કર્યું કે નહીં, અને પૈસા મળ્યા કે નહીં. જેમ કે, આજે આખો દિવસ કામ કર્યું, બસો રૂપિયા મળ્યા.",
    yesOrNo: "બરાબર હોય તો હા બોલો. ખોટું હોય તો શું બદલવું તે કહો.",
    askChange: "શું બદલવું છે?", saved: "લખી લીધું.", dropped: "સારું, નથી લખ્યું.",
    balance: (d, e, g, u) => `${d} દિવસ કામ થયું. ${e} રૂપિયા થયા, ${g} રૂપિયા મળી ગયા. ${u} રૂપિયા બાકી છે.`,
    overpaid: (d, e, g, x) => `${d} દિવસ કામ થયું. ${e} રૂપિયા થયા, ${g} રૂપિયા મળી ગયા. ${x} રૂપિયા વધારે મળ્યા છે.`,
  },
  pa: {
    locale: "pa-IN", today: "ਅੱਜ", yesterday: "ਕੱਲ੍ਹ",
    day: { full: "ਪੂਰਾ ਦਿਨ ਕੰਮ", half: "ਅੱਧਾ ਦਿਨ ਕੰਮ", none: "ਕੰਮ ਨਹੀਂ ਕੀਤਾ" },
    overtime: (h) => `${h} ਘੰਟੇ ਓਵਰਟਾਈਮ`, paid: (r) => `${r} ਰੁਪਏ ਮਜ਼ਦੂਰੀ ਮਿਲੀ`, advance: (r) => `${r} ਰੁਪਏ ਐਡਵਾਂਸ ਲਿਆ`,
    changes: "ਪਹਿਲਾਂ ਜੋ ਲਿਖਿਆ ਸੀ, ਉਹ ਬਦਲੇਗਾ।", isRight: "ਠੀਕ ਹੈ?",
    askDay: (w) => `${w} ਕੰਮ ਕੀਤਾ? ਪੂਰਾ ਦਿਨ ਜਾਂ ਅੱਧਾ ਦਿਨ?`,
    askKind: (r) => `${r} ਰੁਪਏ ਮਜ਼ਦੂਰੀ ਦੇ ਮਿਲੇ, ਜਾਂ ਐਡਵਾਂਸ ਲਿਆ?`,
    askAmount: "ਕਿੰਨੇ ਰੁਪਏ ਮਿਲੇ?",
    askMore: (o, n) => `${o} ਰੁਪਏ ਪਹਿਲਾਂ ਹੀ ਲਿਖੇ ਹਨ। ਇਹ ${n} ਰੁਪਏ ਉਸ ਤੋਂ ਇਲਾਵਾ ਮਿਲੇ, ਜਾਂ ਕੁੱਲ ${n} ਰੁਪਏ ਹੀ ਮਿਲੇ?`,
    oldDue: (r) => `ਪਹਿਲਾਂ ਦੇ ${r} ਰੁਪਏ ਬਾਕੀ ਸਨ।`, oldTaken: (r) => `ਪਹਿਲਾਂ ${r} ਰੁਪਏ ਵੱਧ ਲਏ ਸਨ।`,
    dayLeft: (w, r) => `${w}: ${r} ਰੁਪਏ ਬਾਕੀ ਹਨ`, oldLeft: (r) => `ਪਹਿਲਾਂ ਦੇ ${r} ਰੁਪਏ ਬਾਕੀ ਹਨ`, moreDays: (n) => `ਹੋਰ ${n} ਦਿਨਾਂ ਦੇ ਵੀ ਬਾਕੀ ਹਨ`, allPaid: "ਸਾਰੇ ਦਿਨਾਂ ਦੇ ਪੈਸੇ ਮਿਲ ਗਏ ਹਨ।",
    notHeard: "ਆਵਾਜ਼ ਸਾਫ਼ ਨਹੀਂ ਆਈ। ਇੱਕ ਵਾਰ ਫਿਰ ਬੋਲੋ।",
    example: "ਦੱਸੋ, ਕੰਮ ਕੀਤਾ ਜਾਂ ਨਹੀਂ, ਅਤੇ ਪੈਸੇ ਮਿਲੇ ਜਾਂ ਨਹੀਂ। ਜਿਵੇਂ, ਅੱਜ ਪੂਰਾ ਦਿਨ ਕੰਮ ਕੀਤਾ, ਦੋ ਸੌ ਰੁਪਏ ਮਿਲੇ।",
    yesOrNo: "ਠੀਕ ਹੈ ਤਾਂ ਹਾਂ ਬੋਲੋ। ਗਲਤ ਹੈ ਤਾਂ ਦੱਸੋ ਕੀ ਬਦਲਣਾ ਹੈ।",
    askChange: "ਕੀ ਬਦਲਣਾ ਹੈ?", saved: "ਲਿਖ ਲਿਆ।", dropped: "ਠੀਕ ਹੈ, ਨਹੀਂ ਲਿਖਿਆ।",
    balance: (d, e, g, u) => `${d} ਦਿਨ ਕੰਮ ਹੋਇਆ। ${e} ਰੁਪਏ ਬਣੇ, ${g} ਰੁਪਏ ਮਿਲ ਚੁੱਕੇ। ${u} ਰੁਪਏ ਬਾਕੀ ਹਨ।`,
    overpaid: (d, e, g, x) => `${d} ਦਿਨ ਕੰਮ ਹੋਇਆ। ${e} ਰੁਪਏ ਬਣੇ, ${g} ਰੁਪਏ ਮਿਲ ਚੁੱਕੇ। ${x} ਰੁਪਏ ਵੱਧ ਮਿਲੇ ਹਨ।`,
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
    oldDue: (r) => `${r} rupees was due from before.`, oldTaken: (r) => `You had taken ${r} rupees extra before.`,
    dayLeft: (w, r) => `${w}, ${r} rupees left`, oldLeft: (r) => `${r} rupees left from before`, moreDays: (n) => `and ${n} more days`, allPaid: "Every day has been paid.",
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

const stop = (lang: Lang) => (["hi", "od", "bn", "pa"].includes(lang) ? "। " : ". ");

export function readBack(entries: DraftEntry[], today: string, lang: Lang, replacing: boolean): string {
  const p = PHRASES[lang];
  const parts = entries.map((e) => {
    const facts = e.day === "unsaid" ? [] : [p.day[e.day ?? "none"]];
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
  const before = b.openingPaise > 0 ? `${p.oldDue(rupees(b.openingPaise))} ` : b.openingPaise < 0 ? `${p.oldTaken(rupees(-b.openingPaise))} ` : "";
  return before + (b.duePaise >= 0
    ? p.balance(num(b.daysWorked), rupees(b.earnedPaise), got, rupees(b.duePaise))
    : p.overpaid(num(b.daysWorked), rupees(b.earnedPaise), got, rupees(-b.duePaise)));
}

const SPOKEN_DAYS = 4;
/** Which days are still unpaid, oldest first. Long lists are cut short, because this is heard, not read. */
export function sayUnpaid(u: { oldPaise: number; days: Unpaid[] }, today: string, lang: Lang): string {
  const p = PHRASES[lang];
  if (!u.oldPaise && !u.days.length) return p.allPaid;
  const rest = u.days.length - SPOKEN_DAYS;
  const near = (d: string) => (d > addDays(today, -7) ? dayName(d, today, lang) : formatDate(d, "dayMonth", p.locale));
  return [
    ...(u.oldPaise ? [p.oldLeft(rupees(u.oldPaise))] : []),
    ...u.days.slice(0, SPOKEN_DAYS).map((d) => p.dayLeft(near(d.date), rupees(d.leftPaise))),
    ...(rest > 0 ? [p.moreDays(rest)] : []),
  ].join(stop(lang)) + stop(lang).trimEnd();
}
