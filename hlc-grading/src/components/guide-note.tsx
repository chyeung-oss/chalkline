import { useGuide } from "@/lib/guide-state";

/** The explanation for one box. It sits with that box while How to use is open. */
export function GuideNote({ target }: { target: string }) {
  const guide = useGuide();
  const steps = guide?.open ? guide.notes.get(target) : undefined;
  if (!steps?.length) return null;
  const number = steps[0]!.number;
  return (
    <aside className="guide-note mt-3 rounded-xl border border-primary bg-accent px-3 py-3 text-left">
      <p className="flex items-center gap-2 text-sm font-semibold text-primary">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground">{number}</span>
        {steps[0]!.title}
      </p>
      {steps.map((step) => (
        <p key={step.title} className="mt-2 text-sm leading-snug text-foreground">{step.line}</p>
      ))}
    </aside>
  );
}
