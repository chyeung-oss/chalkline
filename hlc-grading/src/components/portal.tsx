import type { ReactNode } from "react";
import { displayMark, KIND_LABEL, type Kind } from "@/lib/scoring";
import { cn } from "@/lib/utils";

export function AssessmentName({ name, kind, align = "start" }: { name: string; kind: Kind; align?: "start" | "end" }) {
  return (
    <span className={cn("inline-flex min-w-0 flex-col leading-tight normal-case", align === "end" && "items-end text-right")}>
      <span className="font-medium">{name}</span>
      <span className="text-[11px] font-normal tracking-normal text-muted-foreground">{KIND_LABEL[kind]}</span>
    </span>
  );
}

export function fmt(v: number | string | null | undefined) {
  if (v == null) return "—";
  if (typeof v === "string") return v;
  return displayMark(v);
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, note, children, className }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border bg-card p-5", className)}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {note && <span className="max-w-xl text-sm text-muted-foreground">{note}</span>}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children, art }: { children: ReactNode; art?: ReactNode }) {
  if (!art) return <p className="rounded-md border border-dashed bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
  return (
    <div className="rounded-md border border-dashed bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">
      <div className="mb-3 flex justify-center">{art}</div>
      <p>{children}</p>
    </div>
  );
}

export function Mark({ v, total }: { v: number | "ABS" | null; total?: number | null }) {
  if (v == null) return <span className="text-muted-foreground">—</span>;
  if (v === "ABS") return <span className="font-medium text-warning">ABS</span>;
  return (
    <span className={cn(v < 50 && "font-medium text-destructive")}>
      {displayMark(v)}%{total ? <span className="ml-1 text-xs text-muted-foreground">/{total}</span> : null}
    </span>
  );
}

export function placeWord(rank: number) {
  const teen = rank % 100;
  const suffix = teen >= 11 && teen <= 13 ? "th" : (["th", "st", "nd", "rd"][rank % 10] ?? "th");
  return `${rank}${suffix}`;
}

export function RankBadge({ rank }: { rank: number }) {
  return (
    <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
      rank === 1 ? "bg-gold text-foreground" : "bg-accent text-accent-foreground")}>{rank}</span>
  );
}

export const tableCls = "w-full text-base leading-6 [&_th]:border-b [&_th]:px-3 [&_th]:py-3 [&_th]:align-middle [&_th]:text-sm [&_th]:font-medium [&_th]:text-muted-foreground [&_td]:border-b [&_td]:px-3 [&_td]:py-3 [&_td]:align-middle [&_tr:last-child_td]:border-b-0";
