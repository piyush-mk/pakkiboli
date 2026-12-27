import { describe, expect, it } from "vitest"
import { reminderIcs } from "@/lib/reminder"

const ODIA_TITLE = "ଆଜିର କାମ ଲେଖାନ୍ତୁ"
const URL_ = "https://pakkiboli.example"

// Unfold per RFC 5545: CRLF followed by a single space is removed.
function unfold(ics: string): string {
  return ics.replace(/\r\n /g, "")
}

describe("reminderIcs", () => {
  it("uses CRLF line endings only", () => {
    const ics = reminderIcs("Note today", URL_, "2026-12-26")
    expect(ics.endsWith("\r\n")).toBe(true)
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/)
  })

  it("has one VEVENT with a daily rule at 19:00 India time", () => {
    const ics = unfold(reminderIcs("Note today", URL_, "2026-12-26"))
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1)
    expect(ics).toContain("RRULE:FREQ=DAILY")
    expect(ics).toContain("DTSTART;TZID=Asia/Kolkata:20261226T190000")
    expect(ics).toContain("DURATION:PT10M")
    expect(ics).toContain("BEGIN:VTIMEZONE")
    expect(ics).toContain("TZID:Asia/Kolkata")
    expect(ics).toContain("TZOFFSETTO:+0530")
    expect(ics).toContain("BEGIN:VALARM")
    expect(ics).toContain("ACTION:DISPLAY")
    expect(ics).toMatch(/UID:.+/)
    expect(ics).toMatch(/DTSTAMP:\d{8}T\d{6}Z/)
    expect(ics).toContain(`URL:${URL_}`)
  })

  it("escapes backslash, semicolon, comma and newline in text", () => {
    const ics = unfold(reminderIcs("a\\b;c,d\ne", URL_, "2026-12-26"))
    expect(ics).toContain("SUMMARY:a\\\\b\\;c\\,d\\ne")
    expect(ics).toContain("DESCRIPTION:a\\\\b\\;c\\,d\\ne")
  })

  it("folds long lines to at most 75 octets", () => {
    const ics = reminderIcs(ODIA_TITLE.repeat(10), URL_, "2026-12-26")
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    }
  })

  it("keeps an Odia title intact after unfolding", () => {
    const title = `${ODIA_TITLE} ${ODIA_TITLE}`
    const ics = reminderIcs(title, URL_, "2026-12-26")
    const unfolded = unfold(ics)
    expect(unfolded).toContain(`SUMMARY:${title}`)
    // Every folded continuation must start on a character boundary.
    for (const line of ics.split("\r\n")) {
      expect(line).not.toContain("\uFFFD")
    }
  })
})
