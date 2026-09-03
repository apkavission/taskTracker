import { describe, expect, it } from "vitest";
import { farewell, greeting, hourHere } from "@/lib/time-of-day";

/**
 * The greeting, against real instants.
 *
 * ---------------------------------------------------------------------------
 * Every time here is written in UTC and asserted against what it is in India,
 * because that is the whole bug: read in the server's zone, nine in the morning
 * in Delhi is the middle of the night somewhere else, and the greeting is wrong
 * in a way nobody notices until a person clocking out at eleven is wished a
 * good evening.
 */

/** 05:30 UTC is 11:00 in India. */
const at = (utc: string) => new Date(`${utc}Z`);

describe("hourHere", () => {
  it("reads the hour in India, not in UTC", () => {
    expect(hourHere(at("2026-09-02T05:30:00"))).toBe(11);
    expect(hourHere(at("2026-09-02T00:00:00"))).toBe(5);
    /* Late UTC rolls into the next Indian day — the case that makes a naive
       `getHours()` wrong by a whole day, not just a few hours. */
    expect(hourHere(at("2026-09-02T20:00:00"))).toBe(1);
  });
});

describe("greeting", () => {
  it("says morning in the morning", () => {
    // 05:30 UTC → 11:00 IST. The exact case from the bug report.
    expect(greeting(at("2026-09-02T05:30:00"))).toBe("Good morning");
    expect(greeting(at("2026-09-02T02:00:00"))).toBe("Good morning");
  });

  it("says afternoon in the afternoon", () => {
    // 08:00 UTC → 13:30 IST.
    expect(greeting(at("2026-09-02T08:00:00"))).toBe("Good afternoon");
    // 11:00 UTC → 16:30 IST, still afternoon.
    expect(greeting(at("2026-09-02T11:00:00"))).toBe("Good afternoon");
  });

  it("says evening in the evening", () => {
    // 12:00 UTC → 17:30 IST.
    expect(greeting(at("2026-09-02T12:00:00"))).toBe("Good evening");
    expect(greeting(at("2026-09-02T16:00:00"))).toBe("Good evening");
  });

  it("never says good night to somebody starting work", () => {
    /* Eleven at night is somebody beginning a late shift. Being wished good
       night as they start is worse than the fixed string this replaced. */
    expect(greeting(at("2026-09-02T17:45:00"))).toBe("Good evening");
  });

  it("changes exactly at noon and at five", () => {
    // 06:29:59 UTC → 11:59:59 IST; 06:30 UTC → 12:00 IST.
    expect(greeting(at("2026-09-02T06:29:59"))).toBe("Good morning");
    expect(greeting(at("2026-09-02T06:30:00"))).toBe("Good afternoon");

    // 11:29:59 UTC → 16:59:59 IST; 11:30 UTC → 17:00 IST.
    expect(greeting(at("2026-09-02T11:29:59"))).toBe("Good afternoon");
    expect(greeting(at("2026-09-02T11:30:00"))).toBe("Good evening");
  });
});

describe("farewell", () => {
  it("does not wish somebody a good evening at eleven in the morning", () => {
    /* The reported bug, stated as the assertion. */
    expect(farewell(at("2026-09-02T05:30:00"))).not.toContain("evening");
    expect(farewell(at("2026-09-02T05:30:00"))).toContain("morning");
  });

  it("matches the part of the day somebody is actually leaving in", () => {
    expect(farewell(at("2026-09-02T08:00:00"))).toContain("afternoon");
    expect(farewell(at("2026-09-02T13:00:00"))).toContain("evening");
  });

  it("says something else to somebody finishing very late", () => {
    // 16:30 UTC → 22:00 IST. "Have a good evening" is most of the way over.
    expect(farewell(at("2026-09-02T16:30:00"))).toBe("Get some rest.");
  });
});
