import { useEffect, useMemo, useState } from "react";
import { a3StillNeeded, a3StillNeededLine, passCheerLines } from "@/lib/scoring";

export const PASS_LINE_MS = 4000;

/** The report-card cheer. Not-yet-passed keeps the calculated A3 line on screen. */
export function PassLine({ name, a1, a2, a3 }: { name: string; a1: number | null; a2: number | null; a3: number | null }) {
  const need = a3StillNeeded(a1, a2, a3);
  const lines = useMemo(() => passCheerLines(name, need.passed), [name, need.passed]);
  const [index, setIndex] = useState(0);
  const [motion, setMotion] = useState(true);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setMotion(!media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  useEffect(() => { setIndex(0); }, [lines]);
  useEffect(() => {
    if (!motion || lines.length < 2) return;
    const id = window.setInterval(() => setIndex((current) => (current + 1) % lines.length), PASS_LINE_MS);
    return () => window.clearInterval(id);
  }, [motion, lines]);
  const line = lines[index] ?? lines[0];
  return (
    <div className="mt-4 rounded-md bg-primary/10 px-4 py-3">
      <p key={line} className="pass-line font-serif text-2xl font-semibold leading-tight text-primary" aria-live="polite">{line}</p>
      {!need.passed && <p className="mt-2 text-lg font-semibold leading-snug">{a3StillNeededLine(need.needed)}</p>}
    </div>
  );
}
