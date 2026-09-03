"use client";

import { useEffect, useRef } from "react";

/**
 * Puts the newest message in view.
 *
 * ---------------------------------------------------------------------------
 * **A conversation opens at the bottom.** That is where the new messages are,
 * and every messaging application anybody has used works this way — opening at
 * the top of a hundred-message thread means scrolling past a year of history to
 * find out what somebody just asked.
 *
 * **Done by scrolling an element into view rather than setting `scrollTop`.**
 * The pane's full height is not known while images are still loading, so a
 * number computed on mount is wrong by however tall the last picture turns out
 * to be. `scrollIntoView` on a marker at the end is right whenever it runs.
 *
 * **Instant, not smooth.** A smooth scroll on arrival is a page visibly moving
 * under somebody who has not touched it yet, and on a long thread it is a
 * second of animation before they can read anything.
 *
 * The parent keys this on the thread and the message count, so it remounts —
 * and therefore scrolls again — when another conversation is opened or a reply
 * is sent.
 */
export function ScrollToLatest() {
  const marker = useRef<HTMLDivElement>(null);

  useEffect(() => {
    marker.current?.scrollIntoView({ block: "end" });
  }, []);

  /* `aria-hidden` because it is a scroll target, not content. A screen reader
     landing on an empty element at the end of a thread learns nothing. */
  return <div ref={marker} aria-hidden />;
}
