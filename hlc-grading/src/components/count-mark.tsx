import { useEffect, useState } from "react";
import { countedMark, countedWhole } from "@/lib/visit-motion";
import { fmt } from "@/components/portal";

function useCount(value: number | null, play: boolean, format: (value: number, progress: number) => string) {
  const [shown, setShown] = useState(() => (play && value != null ? format(value, 0) : null));
  useEffect(() => {
    if (!play || value == null) {
      setShown(null);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 1000);
      setShown(format(value, progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [play, value, format]);
  return shown;
}

/** Counts from 0 to the real mark in about 1 second. A missing mark does not count. */
export function CountMark({ value, play, missing }: { value: number | null; play: boolean; missing?: string }) {
  const shown = useCount(value, play, countedMark);
  if (value == null) return <>{missing ?? fmt(value)}</>;
  if (!play || shown == null) return <>{fmt(value)}</>;
  return <>{shown}</>;
}

/** Counts a leaderboard whole number from 0. */
export function CountNumber({ value, play }: { value: number; play: boolean }) {
  const shown = useCount(value, play, countedWhole);
  if (!play || shown == null) return <>{value}</>;
  return <>{shown}</>;
}
