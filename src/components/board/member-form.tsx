"use client";

import { useActionState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { addProjectMember } from "@/lib/actions/requests";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import type { StaffRow } from "@/types/database";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Put somebody on a project.
 *
 * The role here is what they are on this project, not what they are in the
 * company — a developer can be the lead on one job and a pair of hands on
 * another, and conflating the two would mean changing somebody's company role to
 * change what they do on one project.
 */
export function MemberForm({
  projectId,
  staff,
}: {
  projectId: string;
  staff: StaffRow[];
}) {
  const [state, action, pending] = useActionState(addProjectMember, idleState);
  useBusyWhile(pending, "Adding project member");

  return (
    <form action={action} className="mt-4 space-y-4">
      <input type="hidden" name="project_id" value={projectId} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Who" required>
          {(id) => (
            <select id={id} name="staff_id" required defaultValue="" className={FIELD}>
              <option value="" disabled>
                Choose somebody
              </option>
              {staff.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.full_name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field label="On this project they are" required>
          {(id) => (
            <select id={id} name="role" defaultValue="developer" className={FIELD}>
              <option value="lead">Lead</option>
              <option value="developer">Developer</option>
              <option value="designer">Designer</option>
              <option value="qa">QA</option>
              <option value="manager">Manager</option>
            </select>
          )}
        </Field>
      </div>

      {state.status !== "idle" && state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={cn(
            "text-sm",
            state.status === "error" ? "text-danger" : "text-success",
          )}
        >
          {state.message}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? (
          <>
            <BrandSpinner />
            Adding
          </>
        ) : (
          "Add to the project"
        )}
      </Button>
    </form>
  );
}
