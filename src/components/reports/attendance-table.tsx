import { MapPin, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/admin/badge";
import type { AttendanceDay } from "@/lib/queries/attendance";

/**
 * Where people clocked in and out.
 *
 * ---------------------------------------------------------------------------
 * **The distance is always shown next to the radius it was measured against.**
 * "180 m" on its own is a number somebody can read as anything; "180 m of 200"
 * is a fact. Splitting them is how a measurement turns into an accusation.
 *
 * **A verdict of `unchecked` is explained rather than drawn as a failure.** It
 * means no workplace has been set for that person — nothing was measured, so
 * nothing was wrong. Colouring it red would report a missing setting as
 * somebody's misconduct.
 *
 * **The coordinates are a link, not a map.** An embedded map is a third-party
 * script on a screen that shows where employees were, and a link to the same
 * place costs nothing and leaks nothing until somebody chooses to click it.
 */
export function AttendanceTable({ days }: { days: AttendanceDay[] }) {
  if (days.length === 0) {
    return (
      <p className="mt-4 rounded-xl border border-dashed border-border bg-surface-2/40 p-6 text-sm text-text-muted">
        Nobody clocked in over these dates.
      </p>
    );
  }

  return (
    /* Its own scroll region. A table with six columns does not fit a phone, and
       a page that scrolls sideways as a whole is worse than one panel that
       does. */
    <div className="mt-4 overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[44rem] text-sm">
        <thead className="border-b border-border bg-surface-2/60 text-left">
          <tr>
            <th className="px-4 py-2.5 font-medium">Who</th>
            <th className="px-4 py-2.5 font-medium">Day</th>
            <th className="px-4 py-2.5 font-medium">In</th>
            <th className="px-4 py-2.5 font-medium">Where</th>
            <th className="px-4 py-2.5 font-medium">Out</th>
            <th className="px-4 py-2.5 font-medium">Where</th>
          </tr>
        </thead>

        <tbody className="divide-y divide-border">
          {days.map((day) => (
            <tr key={day.id}>
              <td className="px-4 py-2.5">{day.person}</td>
              <td className="whitespace-nowrap px-4 py-2.5 text-text-muted">
                {date(day.onDate)}
              </td>

              <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">
                {time(day.clockIn)}
              </td>
              <td className="px-4 py-2.5">
                <Where
                  verdict={day.inVerdict}
                  distance={day.inDistanceM}
                  radius={day.site?.radiusM ?? null}
                  lat={day.inLat}
                  lng={day.inLng}
                />
              </td>

              <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">
                {day.clockOut ? time(day.clockOut) : <Still />}
              </td>
              <td className="px-4 py-2.5">
                {day.clockOut && (
                  <Where
                    verdict={day.outVerdict}
                    distance={day.outDistanceM}
                    radius={day.site?.radiusM ?? null}
                    lat={day.outLat}
                    lng={day.outLng}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Where({
  verdict,
  distance,
  radius,
  lat,
  lng,
}: {
  verdict: string | null;
  distance: number | null;
  radius: number | null;
  lat: number | null;
  lng: number | null;
}) {
  /*
    Nothing was measured, because nothing was set.

    Said as a setting rather than as a result. A person reading a column of
    "unchecked" without this concludes the feature is broken, when in fact
    nobody has told it where the office is.
  */
  if (verdict === "unchecked" || verdict === null) {
    return (
      <span className="text-xs text-text-subtle">
        No workplace set for them
      </span>
    );
  }

  const inside = verdict === "inside";
  const borderline = verdict === "borderline";

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge tone={inside ? "success" : borderline ? "warning" : "danger"}>
        {inside ? "At the site" : borderline ? "Just outside" : "Away"}
      </Badge>

      {/* The reading and what it was measured against, together. */}
      {distance !== null && (
        <span className="whitespace-nowrap text-xs tabular-nums text-text-muted">
          {Math.round(distance)} m{radius !== null && ` of ${radius}`}
        </span>
      )}

      {lat !== null && lng !== null && (
        /* A link, not an embedded map. See the note at the top. */
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Open this position on a map"
          className="text-text-subtle transition-colors hover:text-accent"
        >
          <MapPin className="size-3.5" aria-hidden />
        </a>
      )}
    </span>
  );
}

/** Clocked in and not out. Not an error — most likely they are still working. */
function Still() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-text-subtle">
      <TriangleAlert className="size-3.5" aria-hidden />
      Still in
    </span>
  );
}

function time(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function date(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** Whether any of these rows could not be checked. Drives the note above. */
export function anyUnchecked(days: AttendanceDay[]): boolean {
  return days.some(
    (day) => day.inVerdict === "unchecked" || day.inVerdict === null,
  );
}

export { type AttendanceDay };
