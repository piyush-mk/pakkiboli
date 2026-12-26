const word = (...w: string[]) => `(?<![\\p{L}\\p{M}])(?:${w.join("|")})(?![\\p{L}\\p{M}])`;

/** "No" or "wrong" in the app's languages. If one is heard, the reply is never a yes. */
export const NO_WORD = new RegExp([
  "नहीं|नही|नाही", "ନାହିଁ|ନାହି|ନାଇଁ", "পাইনি|দেয়নি|দেননি|হয়নি", "లేదు", "\\bnahi?n?\\b|\\bnot\\b|n't\\b|\\bno\\b",
  word("ना", "न", "ନା", "ନାଁ", "না", "na", "naa", "nope"),
  "गलत|ग़लत|चूक|चुक", "ଭୁଲ|ମିଛ", "ভুল|মিথ্যা", "కాదు|తప్పు|వద్దు", "मत लिख|नको", "\\bwrong\\b|\\bgalat\\b|\\bincorrect\\b",
].join("|"), "iu");
