"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";

// A link to a lesson that starts loading it when the learner shows they're about to open it: the pointer over it, a
// finger on it, or the keyboard on it (docs/performance.md). A lesson page is dynamic, so a plain link prefetches
// nothing; prefetching every lesson in the outline would render dozens of pages no one opens. On intent, the whole page
// is fetched, and the click shows it from what arrived meanwhile (Next keeps it for 5 minutes; marking a lesson complete
// clears it, revalidatePath in actions/lessons.ts).

export function IntentLink({ onMouseEnter, onFocus, onTouchStart, ...props }: ComponentProps<typeof Link>) {
  const [intent, setIntent] = useState(false);
  return (
    <Link
      {...props}
      prefetch={intent ? true : false}
      onMouseEnter={(event) => {
        setIntent(true);
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        setIntent(true);
        onFocus?.(event);
      }}
      onTouchStart={(event) => {
        setIntent(true);
        onTouchStart?.(event);
      }}
    />
  );
}
