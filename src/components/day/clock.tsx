"use client";

import { useActionState, useRef, useState } from "react";
import { LogIn, LogOut, MapPin } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { clockIn, clockOut } from "@/lib/actions/day";
import { idleState } from "@/lib/actions/state";
import { locationErrorMessage } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Start and finish, as one control that is only ever one thing.
 *
 * Never both buttons at once: whichever action makes sense now is the only one
 * on screen. Two buttons where one is disabled makes somebody read both and
 * decide, every morning, forever.
 *
 * **Finishing is disabled until the day is written up**, with the reason on the
 * button rather than behind a click. The action refuses it as well — this is
 * about not offering something that will fail, and the refusal is what makes the
 * rule real.
 *
 * ---------------------------------------------------------------------------
 * **Both presses carry a location.**
 *
 * The owner's rule, 2026-08-30: clocking in should check you are at or near the
 * work address on your record. So the press asks the browser where it is first
 * and submits afterwards — no key, no bill, and nothing sent to anybody else.
 *
 * The order matters and it is the awkward part of this component: the location
 * arrives in a callback, long after the click. So the click is intercepted, the
 * coordinates are written straight into the hidden inputs, and the form is then
 * submitted for real. Writing to the DOM by hand is not how this application
 * does anything else — it is done here because React state is not guaranteed to
 * have reached the DOM by the time the callback wants to submit, and a form that
 * sometimes posts empty coordinates would refuse people at random.
 *
 * **Waiting is visible.** A GPS fix takes a few seconds on a cold start, and a
 * button that looks broken for four seconds gets pressed four times.
 */
export function Clock({
  started,
  finished,
  hasLogs,
  fenced,
}: {
  started: boolean;
  finished: boolean;
  hasLogs: boolean;
  /** Whether a work address has been set for this person. Changes what we say. */
  fenced: boolean;
}) {
  const [inState, startDay, starting] = useActionState(clockIn, idleState);
  useBusyWhile(starting, "Working");
  const [outState, endDay, ending] = useActionState(clockOut, idleState);
  useBusyWhile(ending, "Working");

  const form = useRef<HTMLFormElement>(null);
  const lat = useRef<HTMLInputElement>(null);
  const lng = useRef<HTMLInputElement>(null);
  const accuracy = useRef<HTMLInputElement>(null);

  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const state = started ? outState : inState;
  const busy = starting || ending || locating;

  /**
   * Get the location, then submit.
   *
   * Returns without preventing anything once the coordinates are in place, which
   * is what lets the second, programmatic submit through.
   */
  function submitWithLocation(event: React.FormEvent<HTMLFormElement>) {
    if (lat.current?.value) {
      /*
        The second, programmatic submit. Let it through — and blank the inputs
        immediately afterwards so this afternoon's clock-out asks the browser
        again instead of reusing this morning's fix.

        `setTimeout` rather than clearing here: the form data is read
        synchronously as this event is dispatched, so anything cleared before
        returning would be cleared *before* it is read, and every press would
        post empty coordinates.
      */
      const inputs = [lat, lng, accuracy];
      setTimeout(() => {
        for (const input of inputs) if (input.current) input.current.value = "";
      }, 0);
      return;
    }

    event.preventDefault();
    setLocationError(null);

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      /* No geolocation at all — an old browser, or a page served over plain
         http. Submitted anyway: the server decides, and it knows whether this
         person has a work address to be measured against. */
      form.current?.requestSubmit();
      return;
    }

    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (lat.current) lat.current.value = String(position.coords.latitude);
        if (lng.current) lng.current.value = String(position.coords.longitude);
        if (accuracy.current)
          accuracy.current.value = String(Math.round(position.coords.accuracy));

        setLocating(false);
        form.current?.requestSubmit();
      },
      (error) => {
        setLocating(false);
        setLocationError(locationErrorMessage(error.code));
      },
      /* High accuracy on purpose: the wifi-only answer is often a kilometre out,
         which is worse than useless for a two-hundred-metre fence. Fifteen
         seconds is long enough for a cold GPS start and short enough that a
         phone indoors gives up rather than hanging. `maximumAge: 0` because a
         cached fix from this morning is exactly the reading not wanted here. */
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  const message =
    locationError ??
    (state.status !== "idle" && state.message ? state.message : null);

  const isError = Boolean(locationError) || state.status === "error";

  return (
    <div className="text-right">
      {finished ? (
        <p className="text-sm text-text-subtle">Nothing more to do today.</p>
      ) : (
        <form
          ref={form}
          action={started ? endDay : startDay}
          onSubmit={submitWithLocation}
        >
          <input ref={lat} type="hidden" name="latitude" />
          <input ref={lng} type="hidden" name="longitude" />
          <input ref={accuracy} type="hidden" name="accuracy" />

          <Button
            type="submit"
            variant={!started || hasLogs ? "primary" : "secondary"}
            disabled={busy || (started && !hasLogs)}
            title={started && !hasLogs ? "Write up the day first" : undefined}
          >
            {busy ? (
              <BrandSpinner />
            ) : started ? (
              <LogOut className="size-4" aria-hidden />
            ) : (
              <LogIn className="size-4" aria-hidden />
            )}
            {locating
              ? "Finding you"
              : starting || ending
                ? started
                  ? "Finishing"
                  : "Starting"
                : started
                  ? "Finish for the day"
                  : "Start the day"}
          </Button>

          {started && !hasLogs && (
            <p className="mt-2 text-xs text-text-subtle">Write up the day first</p>
          )}
        </form>
      )}

      {!finished && fenced && (
        <p className="mt-2 flex items-center justify-end gap-1.5 text-xs text-text-subtle">
          <MapPin className="size-3" aria-hidden />
          Checked against your work address
        </p>
      )}

      {message ? (
        <p
          role={isError ? "alert" : "status"}
          className={cn(
            "measure ml-auto mt-3 text-sm",
            isError ? "text-danger" : "text-success",
          )}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
