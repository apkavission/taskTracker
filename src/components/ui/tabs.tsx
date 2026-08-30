import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Tabs, made of links rather than state.
 *
 * **Which tab you are on lives in the URL.** That is the whole design decision
 * and everything good about these follows from it:
 *
 *   A refresh keeps you where you were, and so does the back button.
 *   A tab can be sent to somebody — "look at the history tab" is a link.
 *   Each tab is rendered on the server, so a screen with three tabs fetches one
 *   tab's data instead of all three and hiding two.
 *
 * The last one is the one that matters as this grows. Tabs held in browser state
 * have to load everything up front, and a year of attendance behind a tab nobody
 * opened is a slow page for everybody.
 *
 * **Marked up as navigation, because that is what it is.** A real `aria-current`
 * on a real link, rather than the `role="tablist"` pattern — which is for tabs
 * that switch panels *in place* and comes with a keyboard contract (arrow keys
 * move, Tab leaves) that links do not have and should not pretend to. A screen
 * reader announces these as what they are: a list of links, one of which is the
 * page you are on.
 */

export interface TabDefinition {
  /** The value in the query string. The first tab's value is also the default. */
  key: string;
  label: string;
  /** A count, where one is useful — "Waiting 3". Hidden when zero. */
  count?: number;
}

/**
 * Which tab to render, given what came in on the URL.
 *
 * Falls back to the first tab for anything unrecognised rather than showing an
 * empty screen: a mistyped or stale `?tab=` in somebody's bookmark should land
 * on the page, not on nothing.
 */
export function activeTab<T extends TabDefinition>(tabs: T[], wanted?: string | string[]): T {
  const key = Array.isArray(wanted) ? wanted[0] : wanted;
  return tabs.find((tab) => tab.key === key) ?? tabs[0];
}

export function Tabs({
  tabs,
  active,
  basePath,
  /** Anything else that must survive the switch — a range filter, a project id. */
  keep,
  className,
}: {
  tabs: TabDefinition[];
  active: string;
  basePath: string;
  keep?: Record<string, string | undefined>;
  className?: string;
}) {
  function href(key: string): string {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(keep ?? {})) {
      if (value) params.set(name, value);
    }
    /* The first tab is the default, so it gets a clean URL. A bare path is the
       one people copy, and it should not carry ?tab=the-obvious-one. */
    if (key !== tabs[0].key) params.set("tab", key);

    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  return (
    <nav
      aria-label="Sections of this page"
      className={cn("-mx-1 overflow-x-auto", className)}
    >
      <ul className="flex min-w-max items-center gap-1 border-b border-border px-1">
        {tabs.map((tab) => {
          const current = tab.key === active;

          return (
            <li key={tab.key}>
              <Link
                href={href(tab.key)}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30",
                  /*
                    The tab you are on is coloured, not just underlined.

                    The brand accent — deep teal on light, bright teal on dark —
                    so it reads as "here" against the muted grey of the others in
                    either theme. An underline alone is easy to miss on a wide
                    screen, and colour alone is not enough on its own either:
                    `aria-current` above is what says it to a screen reader, and
                    the weight change says it to somebody who cannot see the hue.
                  */
                  current
                    ? "rounded-t-lg border-accent bg-accent-soft font-semibold text-accent"
                    : "border-transparent text-text-muted hover:border-border-strong hover:text-text",
                )}
              >
                {tab.label}
                {tab.count ? (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs tabular-nums",
                      current ? "bg-accent text-accent-fg" : "bg-surface-2 text-text-muted",
                    )}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * A row of range choices — a day, a month, a year.
 *
 * The same idea as the tabs and deliberately a different shape, because it is a
 * different question. Tabs are "which part of this screen"; this is "how much of
 * it", and two identical-looking rows stacked on top of each other would be read
 * as one broken control.
 */
export function RangeLinks({
  ranges,
  active,
  basePath,
  keep,
}: {
  ranges: { key: string; label: string }[];
  active: string;
  basePath: string;
  keep?: Record<string, string | undefined>;
}) {
  function href(key: string): string {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(keep ?? {})) {
      if (value) params.set(name, value);
    }
    if (key !== ranges[0].key) params.set("range", key);

    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  return (
    <div
      className="inline-flex rounded-lg border border-border bg-surface p-1"
      role="group"
      aria-label="How far back"
    >
      {ranges.map((range) => {
        const current = range.key === active;

        return (
          <Link
            key={range.key}
            href={href(range.key)}
            aria-current={current ? "true" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              current
                ? "bg-accent text-accent-fg"
                : "text-text-muted hover:bg-surface-2 hover:text-text",
            )}
          >
            {range.label}
          </Link>
        );
      })}
    </div>
  );
}
