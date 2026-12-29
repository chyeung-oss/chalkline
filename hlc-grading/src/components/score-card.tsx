import type { ReactNode } from "react";
import { AssessmentName } from "@/components/portal";
import { classAverageBeside, classRangeBar, homeworkMeanLetter, studentMarkPercent, type Kind } from "@/lib/scoring";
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

function classStatLabel(paper: Paper, value: number | null): string {
  if (paper.kind === "HW") return homeworkMeanLetter(value) ?? "—";
  return classAverageBeside(paper.kind, paper.total, value) ?? "—";
}

/** One paper: the student's mark in a circle, the total beside it, and the class Low, Mean, and High. Homework Low, Mean, and High are letters. */
export function ScoreCard({ paper, date, mark }: { paper: Paper; date: string; mark: string }) {
  const mean = paper.stats.mean ?? paper.average;
  const lowLabel = classStatLabel(paper, paper.stats.low);
  const meanLabel = classStatLabel(paper, mean);
  const highLabel = classStatLabel(paper, paper.stats.high);
  const mine = studentMarkPercent(paper);
  const bar = classRangeBar(paper.stats.low, mean, paper.stats.high, mine);
  const outOf = paper.kind !== "HW" && paper.total != null ? `Out of ${paper.total} pts` : null;
  const longMark = mark.length > 4;

  return (
    <article className="rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-1.5">
        <AssessmentName name={paper.title} kind={paper.kind} />
        <p className="text-xs text-muted-foreground">{date}</p>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-3">
        <span
          className={cn(
            "score-circle inline-flex size-20 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-accent px-2 text-center font-serif font-semibold tabular-nums text-primary",
            longMark ? "text-xs leading-tight" : "text-3xl leading-none",
            scoreTone(paper),
          )}
        >
          {mark}
        </span>
        {outOf ? <p className="text-sm text-muted-foreground">{outOf}</p> : null}
      </div>
      <div className="mt-3 rounded-lg bg-muted px-2.5 py-2.5">
        <div className="relative mx-1 h-6" aria-hidden="true">
          <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-border" />
          {bar ? (
            <>
              <span className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-primary/50" style={{ left: `${bar.low}%`, width: `${Math.max(bar.high - bar.low, 0)}%` }} />
              <RangeMark left={bar.low}><span className="block h-2.5 w-0.5 bg-primary/70" /></RangeMark>
              {bar.mean != null ? <RangeMark left={bar.mean}><span className="block h-3.5 w-0.5 bg-chart-2" /></RangeMark> : null}
              <RangeMark left={bar.high}><span className="block h-2.5 w-0.5 bg-primary/70" /></RangeMark>
              {bar.mine != null ? <RangeMark left={bar.mine}><span className="block size-3 rounded-full border-2 border-primary bg-card shadow-sm" /></RangeMark> : null}
            </>
          ) : null}
        </div>
        <dl className="mt-2 grid grid-cols-3 gap-1 text-xs">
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
