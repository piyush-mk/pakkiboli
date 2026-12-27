import { test } from "vitest";
import { writeFileSync } from "node:fs";
import { sameMeaning, translateStatement } from "../src/lib/statements";
import type { Lang } from "../src/lib/types";

process.loadEnvFile(".env");
const CASES: [Lang, string][] = [
  ["od", "ଠିକାଦାର ରମେଶ ସାହୁ ମୋତେ 12 ଦିନର ମଜୁରୀ ଦେଇନାହାନ୍ତି। 7200 ଟଙ୍କା ବାକି ଅଛି। ମାଗିଲେ କାଲି ଦେବି କହନ୍ତି।"],
  ["hi", "ठेकेदार ने मुझे 12 दिन की मजदूरी नहीं दी, 7200 बाकी है। मांगता हूँ तो बोलता है कल आना।"],
  ["hi", "मैंने 2000 एडवांस लिया था, उसका हिसाब बाकी है। बाकी पैसे ठेकेदार ने नहीं दिए।"],
  ["bn", "ঠিকাদার আমাকে গালি দিয়েছে আর 3 দিনের টাকা কেটে নিয়েছে। 1800 টাকা পাওনা আছে।"],
  ["te", "కాంట్రాక్టర్ నాకు 5 రోజుల కూలి ఇవ్వలేదు. 3500 బాకీ ఉంది."],
  ["ta", "மேஸ்திரி 4 நாள் கூலி தரல. 2800 பாக்கி இருக்கு. கேட்டா வேலைக்கு வராதேன்னு சொல்றாரு."],
  ["mr", "ठेकेदाराने माझा फोन उचलणं बंद केलं. 6 दिवसांचे 4200 बाकी आहेत."],
];
const WRONG: [string, string][] = [
  ["7200 ଟଙ୍କା ବାକି ଅଛି। ଠିକାଦାର ଦେଉନାହାନ୍ତି।", "I owe him 7200 rupees. The contractor is not giving it."],
  ["కాంట్రాక్టర్ నాకు 5 రోజుల కూలి ఇవ్వలేదు. 3500 బాకీ ఉంది.", "The labourer was not paid for 5 days and is furious. 3500 is due."],
  ["ठेकेदाराने माझा फोन उचलणं बंद केलं. 6 दिवसांचे 4200 बाकी आहेत.", "The contractor is not picking up my calls. I have 4200 to pay in 6 days."],
  ["ঠিকাদার আমাকে গালি দিয়েছে আর 3 দিনের টাকা কেটে নিয়েছে।", "The contractor has not paid me for 3 days."],
];
test("who owes whom survives translation, or nothing is shown", async () => {
  const to = (l: Lang): Lang[] => (["en", "hi", "od", "ta"] as const).filter((x) => x !== l);
  const out = await Promise.all(CASES.map(async ([l, t]) => `[${l}] ${t}\n` + (await Promise.all(to(l).map(async (x) => `   ${x}: ${await translateStatement(t, l, x).catch((e) => `NOT SHOWN (${e.message})`)}`))).join("\n")));
  const wrong = await Promise.all(WRONG.map(async ([o, t]) => { const r = await sameMeaning(o, t); return `${r.choice === "same" && r.p >= 0.9 ? "MISSED" : "caught"} ${r.choice} ${r.p.toFixed(2)} ${t}`; }));
  writeFileSync(".data/eval-translate.txt", [...out, ...wrong].join("\n"));
}, 90_000);
