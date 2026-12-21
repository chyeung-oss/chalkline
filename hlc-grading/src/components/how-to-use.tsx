import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PAGE_GUIDE, type GuidePage } from "@/lib/page-guide";
import { useAppState } from "@/lib/app-state";

function clearHighlight() {
  document.querySelectorAll(".guide-highlight").forEach((node) => node.classList.remove("guide-highlight"));
}

function highlightTarget(target: string) {
  clearHighlight();
  const node = document.querySelector(`[data-guide="${target}"]`);
  if (!(node instanceof HTMLElement)) return;
  node.classList.add("guide-highlight");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof node.scrollIntoView === "function") {
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }
}

/** Student-only. Walks this page one item at a time and highlights the control being explained. */
export function HowToUse({ page, onStep }: { page: GuidePage; onStep?: (target: string) => void }) {
  const { role } = useAppState();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const guide = PAGE_GUIDE[page];
  const current = guide.steps[step] ?? guide.steps[0]!;
  const last = step >= guide.steps.length - 1;

  useEffect(() => {
    if (!open) {
      clearHighlight();
      return;
    }
    onStepRef.current?.(current.target);
    highlightTarget(current.target);
    const frame = window.requestAnimationFrame(() => highlightTarget(current.target));
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      clearHighlight();
    };
  }, [open, current.target]);

  if (role !== "student") return null;

  function openGuide() {
    setStep(0);
    setOpen(true);
  }

  return (
    <>
      <Button type="button" variant="outline" className="min-h-11 min-w-11" onClick={openGuide}>
        How to use
      </Button>
      {open ? (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <div className="pointer-events-none absolute inset-0 bg-foreground/35" />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="pointer-events-auto relative max-h-[min(28rem,80vh)] w-full max-w-lg overflow-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id={titleId} className="font-serif text-2xl font-semibold">{guide.heading}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Step {step + 1} of {guide.steps.length}</p>
            <h3 className="mt-4 text-lg font-semibold">{current.title}</h3>
            <p className="mt-2 text-base">{current.line}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="min-h-11 min-w-11" disabled={step === 0} onClick={() => setStep((n) => Math.max(0, n - 1))}>Back</Button>
              {last ? null : (
                <Button type="button" className="min-h-11 min-w-11" onClick={() => setStep((n) => Math.min(guide.steps.length - 1, n + 1))}>Next</Button>
              )}
              <Button ref={closeRef} type="button" variant={last ? "default" : "outline"} className="min-h-11 min-w-11" onClick={() => setOpen(false)}>Close</Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
