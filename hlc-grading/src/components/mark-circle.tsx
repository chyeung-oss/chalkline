import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Canvas-style circle for a student's mark, the class mean, or the paper total. */
export function MarkCircle({
  value,
  kind,
}: {
  value: ReactNode;
  kind: "score" | "mean" | "total";
}) {
  return (
    <span
      className={cn(
        "inline-flex size-14 min-h-11 min-w-11 items-center justify-center rounded-full border-2 px-1 text-center text-sm font-semibold tabular-nums leading-tight",
        kind === "score" && "border-primary bg-accent text-accent-foreground",
        kind === "mean" && "border-chart-2 bg-warning-soft text-foreground",
        kind === "total" && "border-border bg-card text-muted-foreground",
      )}
    >
      {value}
    </span>
  );
}
