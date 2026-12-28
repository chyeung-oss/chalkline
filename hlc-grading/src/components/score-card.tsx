import type { ReactNode } from "react";
import { AssessmentName } from "@/components/portal";
import { classAverageBeside, classRangeBar, studentMarkPercent, type Kind } from "@/lib/scoring";
import { paperScoreEffect } from "@/lib/paper-effect";
import { cn } from "@/lib/utils";

type Paper = {
  title: string;
  kind: Kind;
  givenOn: string | null;
  total: number | null;
  grade: string | null;
  score: number | null;
  absent: boolean;
  average: number | null;
  stats: { mean: number | null; low: number | null; high: number | null };
};

function scoreTone(paper: Paper): string {
  const effect = paperScoreEffect(paper);
  if (effect === "full") return "score-full";
  if (effect === "low") return "score-low";
  if (effect === "glow") return "score-glow";
  return "";
}

function RangeMark({ left, children }: { left: number; children: ReactNode }) {
  return (
    <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${left}%` }}>
      {children}
    </span>
  );
}

/** One paper: the student's mark in a large circle, the total beside it, and the class Low, Mean, and High. */
export function ScoreCard({ paper, date, mark }: { paper: Paper; date: string; mark: string }) {
  const mean = paper.stats.mean ?? paper.average;
  const lowLabel = classAverageBeside(paper.kind, paper.total, paper.stats.low) ?? "—";
  const meanLabel = classAverageBeside(paper.kind, paper.total, mean) ?? "—";
  const highLabel = classAverageBeside(paper.kind, paper.total, paper.stats.high) ?? "—";
  const mine = studentMarkPercent(paper);
  const bar = classRangeBar(paper.stats.low, mean, paper.stats.high, mine);
  const outOf = paper.kind !== "HW" && paper.total != null ? `Out of ${paper.total} pts` : null;
  const longMark = mark.length > 4;

  return (
    <article className="rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <AssessmentName name={paper.title} kind={paper.kind} />
        <p className="text-sm text-muted-foreground">{date}</p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <span
          className={cn(
            "score-circle inline-flex size-32 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-[3px] border-primary bg-accent px-3 text-center font-serif font-semibold tabular-nums text-primary",
            longMark ? "text-sm leading-tight" : "text-5xl leading-none",
            scoreTone(paper),
          )}
        >
          {mark}
        </span>
        {outOf ? <p className="text-lg text-muted-foreground">{outOf}</p> : null}
      </div>
      <div className="mt-5 rounded-xl bg-muted px-4 py-4">
        <div className="relative mx-1 h-8" aria-hidden="true">
          <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-border" />
          {bar ? (
            <>
              <span className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-primary/50" style={{ left: `${bar.low}%`, width: `${Math.max(bar.high - bar.low, 0)}%` }} />
              <RangeMark left={bar.low}><span className="block h-3 w-0.5 bg-primary/70" /></RangeMark>
              {bar.mean != null ? <RangeMark left={bar.mean}><span className="block h-4 w-0.5 bg-chart-2" /></RangeMark> : null}
              <RangeMark left={bar.high}><span className="block h-3 w-0.5 bg-primary/70" /></RangeMark>
              {bar.mine != null ? <RangeMark left={bar.mine}><span className="block size-3.5 rounded-full border-2 border-primary bg-card shadow-sm" /></RangeMark> : null}
            </>
          ) : null}
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <div>
            <dt className="text-muted-foreground">Low</dt>
            <dd className="font-medium tabular-nums">{lowLabel}</dd>
          </div>
          <div className="text-center">
            <dt className="text-muted-foreground">Mean</dt>
            <dd className="font-medium tabular-nums">{meanLabel}</dd>
          </div>
          <div className="text-right">
            <dt className="text-muted-foreground">High</dt>
            <dd className="font-medium tabular-nums">{highLabel}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
