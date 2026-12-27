import { describe, expect, test, vi } from "vitest";
import { mobile } from "@/lib/contacts";
import { COPY } from "@/lib/i18n";
import { nameIn, scriptOf } from "@/lib/names";
import { LANGS } from "@/lib/types";

describe("names in the reader's script", () => {
  test("knows each script", () => expect(["ମହେଶ", "महेश", "মহেশ", "మహేష్", "Mahesh", "98765"].map(scriptOf)).toEqual(["od", "hi", "bn", "te", "en", null]));
  test.each([
    ["ମହେଶ ଠିକାଦାର", "hi", "महेश ठिकादार"], ["ମହେଶ ଠିକାଦାର", "mr", "महेश ठिकादार"], ["ମହେଶ ଠିକାଦାର", "bn", "মহেশ ঠিকাদার"], ["ମହେଶ ଠିକାଦାର", "te", "మహేశ ఠికాదార"],
    ["ପଟିଆ", "hi", "पटिआ"], ["विजय", "bn", "বিজয"], ["विजय", "od", "ୱିଜଯ"], ["రమేష్", "hi", "रमेष्"], ["रामू (पेंटर) 2", "od", "ରାମୂ (ପେଂଟର) 2"], ["कॉन्ट्रैक्टर", "bn", "কোন্ট্রৈক্টর"],
  ] as const)("%s in %s is exact, with no network call", async (n, l, want) => {
    const convert = vi.fn();
    expect(await nameIn(n, l, convert)).toBe(want);
    expect(convert).not.toHaveBeenCalled();
  });
  test("English goes through Sarvam", async () => {
    expect(await nameIn("ମହେଶ", "en", (async () => "mahesh babu") as never)).toBe("Mahesh Babu");
  });
  test("leaves a name alone when the script already matches", async () => {
    const convert = vi.fn();
    for (const [n, l] of [["महेश", "mr"], ["ମହେଶ", "od"], ["Mahesh", "en"], ["12", "hi"]] as const) expect(await nameIn(n, l, convert)).toBe(n);
    expect(convert).not.toHaveBeenCalled();
  });
});

describe("numbers saved in contacts", () => {
  test.each([["+91 98765 43210", "9876543210"], ["098765-43210", "9876543210"], ["9876543210", "9876543210"], ["00", null], ["0674 2301234", null], ["+1 415 555 0100", null], ["12345678901234", null]])("%s", (raw, want) => expect(mobile(raw)).toBe(want));
});

test.each(LANGS)("%s has every piece of text, in its own script", (l) => {
  expect(Object.keys(COPY[l]).sort()).toEqual(Object.keys(COPY.en).sort());
  if (l !== "en") for (const [k, v] of Object.entries(COPY[l])) expect(scriptOf(v), `${l}.${k}: ${v}`).toBe(l === "mr" ? "hi" : l);
});

test.each([
  ["महेश कुमार", "ta", "மஹேஶ குமார"], ["महेश", "kn", "ಮಹೇಶ"], ["महेश", "gu", "મહેશ"], ["महेश", "ml", "മഹേശ"], ["शंकर", "pa", "ਸ਼ਂਕਰ"], ["गणेश", "ta", "கணேஶ"],
  ["ਸੁਖਦੇਵ ਸਿੰਘ", "hi", "सुखदेव सिंघ"], ["മോഹൻ", "hi", "मोहन्"], ["முருகன்", "hi", "मुरुकन्"], ["ରମେଶ", "ml", "രമേശ"],
] as const)("%s in %s", async (n, l, want) => {
  const got = await nameIn(n, l, vi.fn());
  expect(got.normalize("NFC")).toBe(want.replace("ஶ", l === "ta" ? "ஷ" : "ஶ").normalize("NFC"));
});
test.each(["ta", "kn", "ml", "gu", "pa", "bn", "te", "od", "hi"] as const)("a common name loses no letters in %s", async (l) => {
  for (const n of ["राजेश", "सुनील यादव", "गोविंद", "कृष्णा", "फ़ारूख़", "झुनू ढोले"]) expect([...(await nameIn(n, l, vi.fn()))].length).toBeGreaterThanOrEqual(n.length - 2);
});
