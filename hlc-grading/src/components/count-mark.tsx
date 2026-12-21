import { useEffect, useState } from "react";
import { countedMark } from "@/lib/visit-motion";
import { fmt } from "@/components/portal";

/** Counts from 0 to the real mark in about 1 second. A missing mark does not count. */
export function CountMark({ value, play, missing }: { value: number | null; play: boolean; missing?: string }) {
  const [shown, setShown] = useState(() => (play && value != null ? countedMark(value, 0) : null));
  useEffect(() => {
    if (!play || value == null) {
      setShown(null);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 1000);
      setShown(countedMark(value, progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [play, value]);
  if (value == null) return <>{missing ?? fmt(value)}</>;
  if (!play || shown == null) return <>{fmt(value)}</>;
  return <>{shown}</>;
}
