"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * The tabs across one project.
 *
 * A client component for one reason: these are separate routes rather than a
 * query string, so knowing which one you are on means knowing the path. The
 * server cannot see it, and passing it down from every page would be four places
 * to forget.
 *
 * **The one you are on is coloured**, in the brand accent — deep teal on light,
 * bright teal on dark. Before this it was styled exactly like the others, which
 * meant a project screen gave no answer to "where am I". `aria-current` says the
 * same thing to a screen reader, and the weight change says it to anybody who
 * cannot tell the hues apart.
 *
 * Matching is exact rather than by prefix: the board is `/p/slug` and every
 * other tab starts with it, so a prefix match would light the board up on all
 * four.
 */
export function ProjectTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Project sections" className="-mx-1 mb-6 overflow-x-auto">
      <ul className="flex min-w-max items-center gap-1 border-b border-border px-1">
        {tabs.map((tab) => {
          const current = pathname === tab.href;

          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "-mb-px block border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30",
                  current
                    ? "rounded-t-lg border-accent bg-accent-soft font-semibold text-accent"
                    : "border-transparent text-text-muted hover:border-border-strong hover:text-text",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
