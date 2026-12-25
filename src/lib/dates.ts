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

// Browsers often ship without Odia names, so they are kept here.
const OD_DAYS = ["ରବିବାର", "ସୋମବାର", "ମଙ୍ଗଳବାର", "ବୁଧବାର", "ଗୁରୁବାର", "ଶୁକ୍ରବାର", "ଶନିବାର"];
const OD_SHORT = ["ରବି", "ସୋମ", "ମଙ୍ଗଳ", "ବୁଧ", "ଗୁରୁ", "ଶୁକ୍ର", "ଶନି"];
const OD_MONTHS = ["ଜାନୁଆରୀ", "ଫେବୃଆରୀ", "ମାର୍ଚ୍ଚ", "ଅପ୍ରେଲ", "ମଇ", "ଜୁନ", "ଜୁଲାଇ", "ଅଗଷ୍ଟ", "ସେପ୍ଟେମ୍ବର", "ଅକ୍ଟୋବର", "ନଭେମ୍ବର", "ଡିସେମ୍ବର"];

type Shape = "weekday" | "weekdayShort" | "month" | "dayMonth" | "full";
export function formatDate(date: string, shape: Shape, locale: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (locale === "or-IN") {
    const w = OD_DAYS[d.getUTCDay()]!;
    const m = OD_MONTHS[d.getUTCMonth()]!;
    const dm = `${d.getUTCDate()} ${m}`;
    return { weekday: w, weekdayShort: OD_SHORT[d.getUTCDay()]!, month: `${m} ${d.getUTCFullYear()}`, dayMonth: dm, full: `${w}, ${dm}` }[shape];
  }
  const o: Record<Shape, Intl.DateTimeFormatOptions> = {
    weekday: { weekday: "long" }, weekdayShort: { weekday: "short" }, month: { month: "long", year: "numeric" },
    dayMonth: { day: "numeric", month: "long" }, full: { weekday: "long", day: "numeric", month: "long" },
  };
  return new Intl.DateTimeFormat(locale, { ...o[shape], timeZone: "UTC", numberingSystem: "latn" }).format(d);
}
