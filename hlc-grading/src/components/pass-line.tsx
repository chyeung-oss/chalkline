import { useMemo } from "react";
import { GuideNote } from "@/components/guide-note";
import { a3StillNeeded, a3StillNeededLine, visitPassLine } from "@/lib/scoring";

/** The report-card cheer. One line for this visit. Not-yet-passed keeps the calculated A3 line on screen. */
export function PassLine({ name, a1, a2, a3 }: { name: string; a1: number | null; a2: number | null; a3: number | null }) {
  const need = a3StillNeeded(a1, a2, a3);
  const line = useMemo(() => visitPassLine(name, need.passed, sessionStorage, Math.random()), [name, need.passed]);
  return (
    <>
      <div className="mt-4 rounded-md bg-primary/10 px-4 py-3" data-guide="pass-line">
        {!need.passed && <p className="text-lg font-semibold leading-snug">{a3StillNeededLine(need.needed)}</p>}
        <p className={need.passed ? "pass-line font-serif text-2xl font-semibold leading-tight text-primary" : "pass-line mt-2 font-serif text-2xl font-semibold leading-tight text-primary"}>{line}</p>
      </div>
      <GuideNote target="pass-line" />
    </>
  );
}
