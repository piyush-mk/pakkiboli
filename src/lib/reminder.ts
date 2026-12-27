// Builds a daily calendar reminder (RFC 5545) at 19:00 India time.

const CRLF = "\r\n";
const LIMIT = 75; // octets per content line, RFC 5545 section 3.1

// Escape a TEXT value: backslash, semicolon, comma and newline.
function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

// Fold one content line so no physical line exceeds 75 octets.
// Continuation lines start with a single space and never split a
// UTF-8 multi-byte character.
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  let limit = LIMIT;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
      limit = LIMIT - 1; // the leading space counts toward the 75 octets
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.map((part, i) => (i === 0 ? part : " " + part)).join(CRLF);
}

function formatUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function uidHost(url: string): string {
  try {
    return new URL(url).host || "pakkiboli";
  } catch {
    return "pakkiboli";
  }
}

/**
 * Returns an iCalendar document with one daily 19:00 (Asia/Kolkata) event
 * starting on `today` (YYYY-MM-DD).
 */
export function reminderIcs(title: string, url: string, today: string): string {
  const day = today.replace(/-/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "PRODID:-//Pakkiboli//Daily reminder//EN",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kolkata",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0530",
    "TZOFFSETTO:+0530",
    "TZNAME:IST",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:pakkiboli-daily-reminder-${day}@${uidHost(url)}`,
    `DTSTAMP:${formatUtcStamp(new Date())}`,
    `DTSTART;TZID=Asia/Kolkata:${day}T190000`,
    "DURATION:PT10M",
    "RRULE:FREQ=DAILY",
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(title)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText(title)}`,
    "TRIGGER:PT0S",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join(CRLF) + CRLF;
}
