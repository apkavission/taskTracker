/**
 * Was this person where they said they would be?
 *
 * The owner's rule, 2026-08-30: an employee's address is on their record in the
 * company website, and clocking in should check they are at it or near it.
 *
 * ---------------------------------------------------------------------------
 * **This is a check, not proof — and that is written here so nobody builds on a
 * promise it cannot keep.**
 *
 * A browser's location comes from the browser. Developer tools will override it
 * in three clicks and there are phone apps that do the same. Anything that would
 * be proof needs hardware nobody here has and a level of surveillance nobody
 * here wants. What this stops is the ordinary case — clocking in from bed — and
 * it is worth having for exactly that.
 *
 * The honest consequence: the distance is **recorded** alongside every clock-in,
 * so a pattern can be seen later. A single reading is evidence of nothing; forty
 * of them are a conversation.
 *
 * ---------------------------------------------------------------------------
 * **Accuracy is part of the answer, not noise to be discarded.**
 *
 * A phone reports how sure it is, in metres, and that number is routinely 20 in
 * the open, 60 in a doorway, and several hundred indoors on wifi alone. A fence
 * that ignores it refuses honest people standing at the door on a bad signal —
 * and the first thing that happens then is that the feature gets switched off.
 *
 * So a reading just outside the fence, but inside it once its own margin of
 * error is allowed for, is accepted and **marked as borderline**. Accepted
 * because refusing somebody who is probably there is the worse mistake; marked
 * because a run of borderline days is something an admin should be able to see.
 *
 * A reading with no useful accuracy at all is refused with an instruction rather
 * than an accusation: it means the phone does not know where it is either.
 */

/** What the browser gave us. Metres for accuracy, as the Geolocation API reports. */
export interface Fix {
  latitude: number;
  longitude: number;
  accuracyMetres: number;
}

/** Where somebody is meant to be, from their record in the company website. */
export interface Fence {
  latitude: number;
  longitude: number;
  radiusMetres: number;
}

export type FenceVerdict =
  | { allowed: true; distanceMetres: number; borderline: boolean; message: string }
  | { allowed: false; distanceMetres: number | null; message: string };

/**
 * Anything worse than this and the reading means nothing.
 *
 * A kilometre of uncertainty cannot answer "are you within two hundred metres" —
 * it can only answer it by accident. Refusing is honest; accepting would be
 * recording a fact that was never established.
 */
const USELESS_ACCURACY_METRES = 1000;

/**
 * How much of a phone's own error we are willing to forgive, at most.
 *
 * Capped rather than trusted in full: a reading that claims 800 metres of error
 * would otherwise forgive 800 metres of distance, which is the fence deleting
 * itself precisely when it matters.
 */
const MAX_FORGIVEN_METRES = 150;

/** Mean Earth radius. Good to a fraction of a percent at these distances. */
const EARTH_RADIUS_METRES = 6_371_000;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/**
 * Distance between two points on the Earth, in metres.
 *
 * The haversine formula: a sphere rather than the true ellipsoid, which is wrong
 * by about half a percent at worst — a metre in two hundred. The fence is a
 * couple of hundred metres wide and the phone is twenty metres unsure, so
 * chasing that half a percent would be precision about the wrong thing.
 */
export function distanceMetres(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(dLon / 2) ** 2;

  return Math.round(EARTH_RADIUS_METRES * 2 * Math.asin(Math.min(1, Math.sqrt(a))));
}

/** Metres, said the way a person says them. */
export function asDistance(metres: number): string {
  if (metres < 1000) return `${metres} m`;
  return `${(metres / 1000).toFixed(metres < 10_000 ? 1 : 0)} km`;
}

/**
 * The whole rule, in one place.
 *
 * Returns a verdict with a sentence in it, because every one of these ends up in
 * front of somebody who is trying to start work and needs to know what to do
 * next — not a code, and not "denied".
 */
export function checkFence(fix: Fix, fence: Fence): FenceVerdict {
  if (
    !Number.isFinite(fix.latitude) ||
    !Number.isFinite(fix.longitude) ||
    Math.abs(fix.latitude) > 90 ||
    Math.abs(fix.longitude) > 180
  ) {
    return {
      allowed: false,
      distanceMetres: null,
      message: "That location did not make sense. Try again in a moment.",
    };
  }

  const accuracy = Number.isFinite(fix.accuracyMetres) ? Math.abs(fix.accuracyMetres) : Infinity;

  if (accuracy > USELESS_ACCURACY_METRES) {
    return {
      allowed: false,
      distanceMetres: null,
      message:
        "Your phone is not sure where it is — the reading is off by more than a kilometre. Step outside or near a window and try again.",
    };
  }

  const distance = distanceMetres(fix, fence);

  if (distance <= fence.radiusMetres) {
    return {
      allowed: true,
      distanceMetres: distance,
      borderline: false,
      message: `You are ${asDistance(distance)} from your work address.`,
    };
  }

  const forgiven = Math.min(accuracy, MAX_FORGIVEN_METRES);

  if (distance <= fence.radiusMetres + forgiven) {
    return {
      allowed: true,
      distanceMetres: distance,
      borderline: true,
      message: `You are ${asDistance(distance)} away — just outside, but your phone is only sure to ${asDistance(Math.round(accuracy))}, so this counts.`,
    };
  }

  return {
    allowed: false,
    distanceMetres: distance,
    message: `You are ${asDistance(distance)} from your work address, and clock-in is set for within ${asDistance(fence.radiusMetres)}. If you are meant to be working from somewhere else today, ask an admin.`,
  };
}

/**
 * What the browser's error codes actually mean, in words.
 *
 * The API's own messages are written for developers ("User denied Geolocation"),
 * and the difference between the three matters to the person reading them: one
 * is fixed in browser settings, one by moving, one by waiting.
 */
export function locationErrorMessage(code: number): string {
  switch (code) {
    case 1:
      return "Location is blocked for this site. Allow it in your browser settings — clocking in needs it.";
    case 2:
      return "Your device could not work out where it is. Turn location on, or step outside and try again.";
    case 3:
      return "Finding your location took too long. Try again — it is usually quicker the second time.";
    default:
      return "Could not get your location. Try again in a moment.";
  }
}
