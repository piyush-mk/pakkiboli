import type { Case } from "./cases";
const t = "2026-12-25", y = "2026-12-24";
/** Written after the prompt was finished and never used to change it. */
export const UNSEEN: Case[] = [
  { lang: "hi", say: "आज का क्या बताऊँ, गया था, शाम को छूटे, चार सौ रुपया थमा दिया", want: [{ d: t, day: "full", wages: 400 }] },
  { lang: "hi", say: "पेमेंट नहीं हुआ अभी, बोलता है हफ्ते में देगा, काम पूरा किया हमने", want: [{ d: t, day: "full" }] },
  { lang: "hi", say: "आधी हाजिरी लगी आज, डेढ़ सौ मिला", want: [{ d: t, day: "half", wages: 150 }] },
  { lang: "hi", say: "कल घर पे था, गाँव से मेहमान आए थे", want: [{ d: y, day: "none" }] },
  { lang: "hi", say: "दो हज़ार पेशगी ली है बेटी की फीस के लिए, आज काम भी किया", want: [{ d: t, day: "full", adv: 2000 }] },
  { lang: "hi", say: "मेरा टोटल कितना हुआ अब तक", want: "balance" },
  { lang: "od", say: "ଆଜି କାମକୁ ଯାଇଥିଲି, ସନ୍ଧ୍ୟା ଯାଏ ରହିଲି, ଚାରିଶହ ଟଙ୍କା ମିଳିଲା", want: [{ d: t, day: "full", wages: 400 }] },
  { lang: "od", say: "ଖରାବେଳ ଯାଏ କାମ ହେଲା, ତାପରେ ସିମେଣ୍ଟ ସରିଗଲା, ଛାଡ଼ିଦେଲେ", want: [{ d: t, day: "half" }] },
  { lang: "od", say: "ପଇସା ମିଳିନି ଏଯାଏ, କାମ ପୂରା କରିଦେଇଛି", want: [{ d: t, day: "full" }] },
  { lang: "od", say: "ପାଞ୍ଚଶହ ଟଙ୍କା ଆଡଭାନ୍ସ ଆଣିଲି, ଆଜି ପୂରା ଦିନ କାମ ବି କଲି", want: [{ d: t, day: "full", adv: 500 }] },
  { lang: "od", say: "ଗତକାଲି ଯାଇନି, ଘରେ କାମ ଥିଲା", want: [{ d: y, day: "none" }] },
  { lang: "od", say: "ମୋ ହିସାବଟା ଟିକେ କହିଲ", want: "balance" },
  { lang: "bn", say: "আজ কাজে যাইনি, শরীরটা ভালো না", want: [{ d: t, day: "none" }] },
  { lang: "bn", say: "পুরো দিন খাটলাম, তিনশো টাকা হাতে দিল", want: [{ d: t, day: "full", wages: 300 }] },
  { lang: "te", say: "ఈరోజు సగం రోజే పని, రెండొందలు ఇచ్చారు", want: [{ d: t, day: "half", wages: 200 }] },
  { lang: "te", say: "పని పూర్తిగా చేశాను కానీ డబ్బులు రేపు ఇస్తానన్నాడు", want: [{ d: t, day: "full" }] },
  { lang: "mr", say: "आज पूर्ण दिवस केला, पण पैसे नाही दिले, उद्या देतो म्हणाला", want: [{ d: t, day: "full" }] },
  { lang: "en", say: "came home at noon only, work got over, he paid two hundred", want: [{ d: t, day: "half", wages: 200 }] },
];
