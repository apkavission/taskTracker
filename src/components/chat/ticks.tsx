import { Check, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * One tick, two ticks, two coloured ticks.
 *
 * ---------------------------------------------------------------------------
 * **What each one actually claims**, so none of them says more than is known:
 *
 *   one tick     written down here, and nobody else has been online since —
 *                so it is still waiting for them
 *   two ticks    somebody else has been online since it was written, so it
 *                reached them
 *   two, blue    somebody else has opened this thread since, so they have read
 *                it
 *
 * The middle one is a statement about the person, not the device: it comes from
 * when they last loaded a page anywhere in the tracker. Claiming more than that
 * would need a heartbeat from every open tab, which is a lot of traffic to
 * sharpen a tick.
 *
 * ---------------------------------------------------------------------------
 * **Why blue rather than the brand teal.**
 *
 * The teal is this application's accent — it is on the send button, the active
 * menu item, every primary control. A read tick in that colour would be one
 * more teal thing among many, and the whole job of the read state is to be
 * *distinguishable at a glance* from the state before it.
 *
 * Blue is the one hue not otherwise in use here, and it is the colour everybody
 * already reads as "seen". Two are declared because the light one is too pale
 * on a dark bubble and the dark one disappears on a light background:
 * `text-info` is chosen against the surface, and the lighter tone against the
 * accent bubble a person's own message sits in.
 */
export function Ticks({
  delivered,
  read,
  /** True on your own messages, where the bubble is the accent colour. */
  onAccent,
  className,
}: {
  delivered: boolean;
  read: boolean;
  onAccent?: boolean;
  className?: string;
}) {
  const label = read
    ? "Read"
    : delivered
      ? "Delivered"
      : "Sent — not delivered yet";

  return (
    <span
      title={label}
      aria-label={label}
      data-testid="ticks"
      data-state={read ? "read" : delivered ? "delivered" : "sent"}
      className={cn("inline-flex items-center", className)}
    >
      {delivered || read ? (
        <CheckCheck
          className={cn(
            "size-3.5",
            read
              ? onAccent
                ? /* On the accent bubble. A light sky reads as blue against
                     teal, where `--info` would sit too close to it. */
                  "text-sky-300"
                : "text-info"
              : onAccent
                ? "text-accent-fg/70"
                : "text-text-subtle",
          )}
          aria-hidden
        />
      ) : (
        <Check
          className={cn(
            "size-3.5",
            onAccent ? "text-accent-fg/70" : "text-text-subtle",
          )}
          aria-hidden
        />
      )}
    </span>
  );
}
