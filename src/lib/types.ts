export const LANGS = ["hi", "od", "bn", "te", "mr", "ta", "kn", "ml", "gu", "pa", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (x: unknown): x is Lang => LANGS.includes(x as Lang);

/** "unsaid": only money was written for the day, nothing about work. */
export type DayType = "full" | "half" | "none" | "unsaid";

/** Where in a recording a value was spoken. Times are in seconds. */
export interface Source {
  clipId: string;
  sha256: string;
  start: number | null;
  end: number | null;
}

export type PayShare = "day_pay" | "half_day_pay" | "all_due" | "half_due" | "not_said";

/** One day as the worker described it. `null` means it wasn't mentioned. */
export interface DraftEntry {
  date: string;
  day: DayType | null;
  overtimeHours: number | null;
  paidPaise: number | null;
  advancePaise: number | null;
  /** Rupees that were mentioned without saying if they were wages or an advance. */
  unclearRupees: number | null;
  /** Pay described without a number, such as "half my pay" or "all of it". Code turns it into rupees. */
  paidShare?: PayShare | null;
  /** Whether new money comes on top of what is already written for the day. */
  adds?: "more" | "total" | null;
  sources: Partial<Record<"day" | "overtime" | "paid" | "advance", Source>>;
}

export interface DayRecord {
  date: string;
  day: DayType;
  overtimeHours: number;
  paidPaise: number;
  advancePaise: number;
  sources: DraftEntry["sources"];
  /** Set when the day was read from a photo of the worker's notebook. */
  paper?: { id: string; sha256: string };
}

export interface Confirmation {
  method: "voice" | "tap";
  source: Source | null;
  probability: number | null;
}

export interface JobTerms {
  contractorName: string;
  contractorPhone: string | null;
  site: string | null;
  /** Today's pay. Earlier days may have had another rate. */
  ratePaise: number;
  overtimePaisePerHour: number | null;
  rates?: Rate[];
  /** Owed from before the record started. Negative if the worker had taken extra. */
  openingPaise?: number;
}
export interface Rate { from: string; ratePaise: number; overtimePaisePerHour: number | null }

/** The facts two people can agree or disagree about for one day. */
export interface DayFacts {
  day: DayType;
  overtimeHours: number;
  paidPaise: number;
  advancePaise: number;
}
export type Standing = "waiting" | "agreed" | "disputed";

export type EventBody =
  | ({ type: "job_created" } & JobTerms)
  | ({ type: "pay_changed" } & Rate)
  | { type: "old_dues"; paise: number }
  | { type: "statement"; text: string; lang: Lang; source: Source }
  | { type: "statement_removed"; statementId: string }
  | { type: "contractor_answered"; date: string; dayEventId: string; shareId: string; answer: "agreed" | "disputed"; theirs: DayFacts | null }
  | ({ type: "day_logged"; replaces: string | null; readBack: string; confirmation: Confirmation } & DayRecord);

export interface LedgerEvent {
  id: string;
  seq: number;
  createdAt: string;
  body: EventBody;
  prevHash: string;
  hash: string;
}

export interface Balance {
  openingPaise: number;
  daysWorked: number;
  earnedPaise: number;
  paidPaise: number;
  advancePaise: number;
  duePaise: number;
  /** Overtime hours logged with no agreed overtime rate, so not in the total. */
  unpricedOvertimeHours: number;
}
