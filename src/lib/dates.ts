const DAY = 86_400_000;

/** Calendar date in India, whatever the server's time zone. */
export function indiaDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** Today and the six days before it, newest first. */
export const loggableDates = (today: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(today, -i));

export const weekday = (date: string, locale = "en-IN"): string => formatDate(date, "weekday", locale);

// Browsers often ship without Odia or Punjabi names, so they are kept here.
const OWN: Record<string, { days: string[]; short: string[]; months: string[] }> = {
  "or-IN": {
    days: ["ରବିବାର", "ସୋମବାର", "ମଙ୍ଗଳବାର", "ବୁଧବାର", "ଗୁରୁବାର", "ଶୁକ୍ରବାର", "ଶନିବାର"], short: ["ରବି", "ସୋମ", "ମଙ୍ଗଳ", "ବୁଧ", "ଗୁରୁ", "ଶୁକ୍ର", "ଶନି"],
    months: ["ଜାନୁଆରୀ", "ଫେବୃଆରୀ", "ମାର୍ଚ୍ଚ", "ଅପ୍ରେଲ", "ମଇ", "ଜୁନ", "ଜୁଲାଇ", "ଅଗଷ୍ଟ", "ସେପ୍ଟେମ୍ବର", "ଅକ୍ଟୋବର", "ନଭେମ୍ବର", "ଡିସେମ୍ବର"],
  },
  "pa-IN": {
    days: ["ਐਤਵਾਰ", "ਸੋਮਵਾਰ", "ਮੰਗਲਵਾਰ", "ਬੁੱਧਵਾਰ", "ਵੀਰਵਾਰ", "ਸ਼ੁੱਕਰਵਾਰ", "ਸ਼ਨੀਵਾਰ"], short: ["ਐਤ", "ਸੋਮ", "ਮੰਗਲ", "ਬੁੱਧ", "ਵੀਰ", "ਸ਼ੁੱਕਰ", "ਸ਼ਨੀ"],
    months: ["ਜਨਵਰੀ", "ਫ਼ਰਵਰੀ", "ਮਾਰਚ", "ਅਪ੍ਰੈਲ", "ਮਈ", "ਜੂਨ", "ਜੁਲਾਈ", "ਅਗਸਤ", "ਸਤੰਬਰ", "ਅਕਤੂਬਰ", "ਨਵੰਬਰ", "ਦਸੰਬਰ"],
  },
};

type Shape = "weekday" | "weekdayShort" | "month" | "dayMonth" | "full";
export function formatDate(date: string, shape: Shape, locale: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const own = OWN[locale];
  if (own) {
    const w = own.days[d.getUTCDay()]!;
    const m = own.months[d.getUTCMonth()]!;
    const dm = `${d.getUTCDate()} ${m}`;
    return { weekday: w, weekdayShort: own.short[d.getUTCDay()]!, month: `${m} ${d.getUTCFullYear()}`, dayMonth: dm, full: `${w}, ${dm}` }[shape];
  }
  const o: Record<Shape, Intl.DateTimeFormatOptions> = {
    weekday: { weekday: "long" }, weekdayShort: { weekday: "short" }, month: { month: "long", year: "numeric" },
    dayMonth: { day: "numeric", month: "long" }, full: { weekday: "long", day: "numeric", month: "long" },
  };
  return new Intl.DateTimeFormat(locale, { ...o[shape], timeZone: "UTC", numberingSystem: "latn" }).format(d);
}
