import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { PAGE_GUIDE, type GuidePage, type GuideStep } from "@/lib/page-guide";
import { useAppState } from "@/lib/app-state";

export type NumberedStep = GuideStep & { number: number };

type GuideValue = {
  page: GuidePage;
  open: boolean;
  setOpen: (open: boolean) => void;
  notes: Map<string, NumberedStep[]>;
};

const GuideContext = createContext<GuideValue | null>(null);

function numberedNotes(page: GuidePage) {
  const notes = new Map<string, NumberedStep[]>();
  let number = 0;
  for (const step of PAGE_GUIDE[page].steps) {
    const current = notes.get(step.target);
    if (current) {
      current.push({ ...step, number: current[0]!.number });
      continue;
    }
    number += 1;
    notes.set(step.target, [{ ...step, number }]);
  }
  return notes;
}

/** Student guide state for one page. Notes stay on the boxes. The page does not scroll. */
export function GuideProvider({ page, children }: { page: GuidePage; children: ReactNode }) {
  const { role } = useAppState();
  const [open, setOpen] = useState(false);
  const notes = useMemo(() => numberedNotes(page), [page]);
  const student = role === "student";

  useEffect(() => {
    document.body.classList.toggle("guide-open", student && open);
    return () => document.body.classList.remove("guide-open");
  }, [student, open]);

  const value = useMemo(() => ({ page, open: student && open, setOpen, notes }), [page, student, open, notes]);
  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}

export function useGuide() {
  return useContext(GuideContext);
}
