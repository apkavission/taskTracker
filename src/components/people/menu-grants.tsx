"use client";

import { useActionState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { GRANTABLE_ITEMS, defaultMenuFor } from "@/lib/auth/menu";
import { saveMenuGrants } from "@/lib/actions/people";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Which screens one person reaches.
 *
 * **The ticks start at what they reach today**, not at their role's default with
 * their own grants quietly missing — otherwise saving without touching anything
 * would silently take a screen away from somebody.
 *
 * **What is stored is the difference from the default.** So a developer promoted
 * to admin picks up the admin screens automatically, rather than keeping a frozen
 * copy of what a developer could see. Anything marked *added* or *removed* is a
 * deliberate difference from what their role gives them.
 *
 * Hiding a link is never the mechanism. `requireMenu()` refuses the route on the
 * server and row-level security refuses the rows underneath regardless of what is
 * ticked here.
 */
export function MenuGrants({
  staffId,
  isAdmin,
  reaches,
}: {
  staffId: string;
  isAdmin: boolean;
  reaches: string[];
}) {
  const [state, action, pending] = useActionState(saveMenuGrants, idleState);
  useBusyWhile(pending, "Saving menu grants");
  const byDefault = new Set(defaultMenuFor(isAdmin));

  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="staff_id" value={staffId} />
      <input type="hidden" name="is_admin" value={String(isAdmin)} />

      <fieldset>
        <legend className="text-sm font-medium">Screens</legend>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {GRANTABLE_ITEMS.map((item) => {
            const has = reaches.includes(item.key);
            const had = byDefault.has(item.key);

            return (
              <label
                key={item.key}
                className="flex items-start gap-3 rounded-lg px-2 py-1.5 text-sm"
              >
                <input
                  type="checkbox"
                  name="menu"
                  value={item.key}
                  defaultChecked={has}
                  className="mt-0.5 size-4 shrink-0 rounded-sm border-border-strong text-accent focus:ring-2 focus:ring-accent/20"
                />
                <span className="min-w-0">
                  {item.label}
                  {has && !had && (
                    <span className="ml-2 text-xs text-accent">added</span>
                  )}
                  {!has && had && (
                    <span className="ml-2 text-xs text-danger">removed</span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending} className="py-2 text-sm">
          {pending ? <BrandSpinner className="size-3" /> : null}
          {pending ? "Saving" : "Save screens"}
        </Button>

        {state.status !== "idle" && state.message ? (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className={cn(
              "measure text-sm",
              state.status === "error" ? "text-danger" : "text-success",
            )}
          >
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
