import { describe, expect, it } from "vitest";
import { asDistance, checkFence, distanceMetres, locationErrorMessage } from "./geo";

/**
 * The fence decides whether somebody can start work, so the two mistakes it can
 * make are not equal and the tests say which is which:
 *
 *   Letting somebody clock in from home is a problem an admin can see later, in
 *   the recorded distance.
 *   Refusing somebody standing at the door is a person locked out of their own
 *   job, at 9am, with nobody to ask.
 *
 * So the borderline cases lean towards letting people in, and these tests pin
 * that lean down rather than leaving it to be re-argued later.
 */

/* A real pair of points: roughly 1.1 km apart in Patna. */
const OFFICE = { latitude: 25.594095, longitude: 85.137566 };
const ELSEWHERE = { latitude: 25.604095, longitude: 85.137566 };

describe("distanceMetres", () => {
  it("is zero for the same point", () => {
    expect(distanceMetres(OFFICE, OFFICE)).toBe(0);
  });

  it("measures a tenth of a degree of latitude as about eleven kilometres", () => {
    const distance = distanceMetres(OFFICE, { ...OFFICE, latitude: OFFICE.latitude + 0.1 });
    expect(distance).toBeGreaterThan(11_000);
    expect(distance).toBeLessThan(11_200);
  });

  it("measures a known short hop", () => {
    // 0.01 degrees of latitude is about 1.11 km anywhere on Earth.
    expect(distanceMetres(OFFICE, ELSEWHERE)).toBeGreaterThan(1_090);
    expect(distanceMetres(OFFICE, ELSEWHERE)).toBeLessThan(1_130);
  });

  it("does not care which way round the two points are", () => {
    expect(distanceMetres(OFFICE, ELSEWHERE)).toBe(distanceMetres(ELSEWHERE, OFFICE));
  });
});

describe("checkFence", () => {
  const fence = { ...OFFICE, radiusMetres: 200 };

  it("lets somebody standing on the spot in", () => {
    const verdict = checkFence({ ...OFFICE, accuracyMetres: 15 }, fence);
    expect(verdict.allowed).toBe(true);
    expect(verdict.distanceMetres).toBe(0);
    if (verdict.allowed) expect(verdict.borderline).toBe(false);
  });

  it("keeps somebody a kilometre away out", () => {
    const verdict = checkFence({ ...ELSEWHERE, accuracyMetres: 15 }, fence);
    expect(verdict.allowed).toBe(false);
    expect(verdict.message).toContain("clock-in is set for within");
  });

  it("forgives a reading just outside when the phone is unsure", () => {
    /* 0.002 degrees is about 222 m — outside a 200 m fence, but the phone says
       it could be 100 m out, so this is somebody probably at the door. */
    const verdict = checkFence(
      { latitude: OFFICE.latitude + 0.002, longitude: OFFICE.longitude, accuracyMetres: 100 },
      fence,
    );
    expect(verdict.allowed).toBe(true);
    if (verdict.allowed) expect(verdict.borderline).toBe(true);
  });

  it("does not forgive more than 150 m however unsure the phone claims to be", () => {
    /* 0.004 degrees is about 444 m. Even a 900 m claimed error only buys 150. */
    const verdict = checkFence(
      { latitude: OFFICE.latitude + 0.004, longitude: OFFICE.longitude, accuracyMetres: 900 },
      fence,
    );
    expect(verdict.allowed).toBe(false);
  });

  it("refuses a reading too vague to mean anything", () => {
    const verdict = checkFence({ ...OFFICE, accuracyMetres: 5_000 }, fence);
    expect(verdict.allowed).toBe(false);
    expect(verdict.message).toContain("not sure where it is");
  });

  it("refuses impossible coordinates rather than measuring them", () => {
    const verdict = checkFence({ latitude: 999, longitude: 0, accuracyMetres: 10 }, fence);
    expect(verdict.allowed).toBe(false);
    expect(verdict.distanceMetres).toBeNull();
  });

  it("treats a missing accuracy as no accuracy at all", () => {
    const verdict = checkFence({ ...OFFICE, accuracyMetres: NaN }, fence);
    expect(verdict.allowed).toBe(false);
  });

  it("respects a wide radius for somebody who moves around", () => {
    const wide = { ...OFFICE, radiusMetres: 50_000 };
    expect(checkFence({ ...ELSEWHERE, accuracyMetres: 20 }, wide).allowed).toBe(true);
  });
});

describe("asDistance", () => {
  it("says metres up to a kilometre and kilometres after", () => {
    expect(asDistance(0)).toBe("0 m");
    expect(asDistance(240)).toBe("240 m");
    expect(asDistance(1_500)).toBe("1.5 km");
    expect(asDistance(42_000)).toBe("42 km");
  });
});

describe("locationErrorMessage", () => {
  it("says what to do about each of the browser's three failures", () => {
    expect(locationErrorMessage(1)).toContain("browser settings");
    expect(locationErrorMessage(2)).toContain("Turn location on");
    expect(locationErrorMessage(3)).toContain("Try again");
    expect(locationErrorMessage(99)).toContain("Try again");
  });
});
