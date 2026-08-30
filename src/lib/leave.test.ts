import { describe, expect, it } from "vitest";
import { asDays, datesBetween, isWeekend, workingDays } from "./leave";

/**
 * This arithmetic is the database's rule written a second time, so the pair only
 * stays honest if one of them is checked. This is that one.
 *
 * The dates are real ones chosen for the property being tested — 2026-08-29 is a
 * Saturday, 2026-08-31 a Monday — so a failure is readable without a calendar.
 */

describe("datesBetween", () => {
  it("includes both ends", () => {
    expect(datesBetween("2026-09-01", "2026-09-03")).toEqual([
      "2026-09-01",
      "2026-09-02",
      "2026-09-03",
    ]);
  });

  it("gives one date for a single day", () => {
    expect(datesBetween("2026-09-01", "2026-09-01")).toEqual(["2026-09-01"]);
  });

  it("gives nothing for a backwards range rather than guessing", () => {
    expect(datesBetween("2026-09-03", "2026-09-01")).toEqual([]);
  });

  it("crosses a month end", () => {
    expect(datesBetween("2026-08-31", "2026-09-01")).toEqual(["2026-08-31", "2026-09-01"]);
  });

  it("survives nonsense instead of looping", () => {
    expect(datesBetween("later", "2026-09-01")).toEqual([]);
  });
});

describe("isWeekend", () => {
  it("knows a Saturday and a Sunday", () => {
    expect(isWeekend("2026-08-29")).toBe(true);
    expect(isWeekend("2026-08-30")).toBe(true);
  });

  it("knows a Monday", () => {
    expect(isWeekend("2026-08-31")).toBe(false);
  });
});

describe("workingDays", () => {
  it("counts a plain week as five", () => {
    expect(workingDays("2026-08-31", "2026-09-04", "full")).toBe(5);
  });

  it("does not charge for the weekend in the middle", () => {
    /*
      Monday to the following Friday: ten working days, not fourteen.

      This is the one that matters. Counting every date in the range is the
      obvious implementation and it quietly takes four days off somebody.
    */
    expect(workingDays("2026-08-31", "2026-09-11", "full")).toBe(10);
  });

  it("does not charge for a company holiday", () => {
    expect(workingDays("2026-08-31", "2026-09-04", "full", ["2026-09-02"])).toBe(4);
  });

  it("ignores a holiday that falls at a weekend", () => {
    expect(workingDays("2026-08-31", "2026-09-04", "full", ["2026-09-05"])).toBe(5);
  });

  it("charges half a day for half a day", () => {
    expect(workingDays("2026-09-01", "2026-09-01", "first_half")).toBe(0.5);
    expect(workingDays("2026-09-01", "2026-09-01", "second_half")).toBe(0.5);
  });

  it("refuses a half day spanning a fortnight, as the database does", () => {
    expect(workingDays("2026-09-01", "2026-09-11", "first_half")).toBe(0);
  });

  it("is zero for a weekend-only request", () => {
    expect(workingDays("2026-08-29", "2026-08-30", "full")).toBe(0);
  });

  it("takes a Set as happily as a list", () => {
    expect(workingDays("2026-08-31", "2026-09-04", "full", new Set(["2026-09-02"]))).toBe(4);
  });
});

describe("asDays", () => {
  it("says the numbers the way a person does", () => {
    expect(asDays(0)).toBe("no working days");
    expect(asDays(0.5)).toBe("half a day");
    expect(asDays(1)).toBe("1 day");
    expect(asDays(3)).toBe("3 days");
    expect(asDays(2.5)).toBe("2.5 days");
  });
});
