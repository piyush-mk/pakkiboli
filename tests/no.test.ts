import { describe, expect, test } from "vitest";
import { NO_WORD } from "@/lib/words";

describe("a spoken no", () => {
  test.each(["না ভুল", "नहीं", "ना ना ठीक नहीं", "गलत है", "ନା", "ନାଇଁ ଭୁଲ୍ ଅଛି", "కాదు", "తప్పు", "नाही", "no", "that's wrong"])("%s", (s) => expect(NO_WORD.test(s)).toBe(true));
  test.each(["हाँ, सही है", "बिल्कुल", "ହଁ, ଠିକ୍ ଅଛି", "হ্যাঁ, ঠিক আছে", "అవును, సరిగ్గా ఉంది", "हो, बरोबर आहे", "yes, right"])("%s is not a no", (s) => expect(NO_WORD.test(s)).toBe(false));
});
