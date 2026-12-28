import { useState } from "react";

export function ScoreTimeline({ points, draw = false }: { points: { id: string; label: string; mine: number | null; average: number | null }[]; draw?: boolean }) {
  const plotted = points.filter((p) => p.mine != null || p.average != null);
  const [picked, setPicked] = useState<string | null>(null);
  if (plotted.length === 0) return <p className="text-sm text-muted-foreground">No test scores yet.</p>;

  const width = 640;
  const height = 220;
  const left = 120;
  const right = 16;
  const top = 16;
  const bottom = 28;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const xAt = (i: number) => left + (plotted.length === 1 ? plotW / 2 : (i / (plotted.length - 1)) * plotW);
  const yAt = (v: number) => top + (1 - Math.min(100, Math.max(0, v)) / 100) * plotH;
  const segments = (pick: (p: (typeof plotted)[number]) => number | null) => {
    const runs: { i: number; v: number }[][] = [];
    let run: { i: number; v: number }[] = [];
    plotted.forEach((p, i) => {
      const v = pick(p);
      if (v == null) {
        if (run.length) runs.push(run);
        run = [];
      } else run.push({ i, v });
    });
    if (run.length) runs.push(run);
    return runs;
  };
  const path = (runs: { i: number; v: number }[][]) => runs.map((run) => run.map((p, i) => `${i === 0 ? "M" : "L"} ${xAt(p.i).toFixed(1)} ${yAt(p.v).toFixed(1)}`).join(" ")).join(" ");
  const chosen = plotted.find((point) => point.id === picked) ?? null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-sm">
        <span className="inline-flex items-center gap-2"><span className="h-0.5 w-6 bg-primary" />You</span>
        <span className="inline-flex items-center gap-2 text-muted-foreground"><span className="h-0.5 w-6 border-t-2 border-dashed border-chart-2" />Class average</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Your percentage and the class average across each test" className="h-auto w-full">
        {[0, 50, 100].map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - right} y1={yAt(tick)} y2={yAt(tick)} stroke="var(--border)" />
            <text x={left - 8} y={yAt(tick) + 4} textAnchor="end" fill="var(--muted-foreground)" fontSize="11">{tick}</text>
          </g>
        ))}
        <path d={path(segments((p) => p.average))} fill="none" stroke="var(--chart-2)" strokeWidth="2" strokeDasharray="5 4" />
        <path className={draw ? "chart-draw" : undefined} pathLength={1} d={path(segments((p) => p.mine))} fill="none" stroke="var(--primary)" strokeWidth="2.5" />
        {plotted.map((p, i) => {
          const y = p.mine != null ? yAt(p.mine) : p.average != null ? yAt(p.average) : top + plotH / 2;
          return (
            <g key={p.id}>
              {p.average != null && <circle cx={xAt(i)} cy={yAt(p.average)} r="3.5" fill="var(--chart-2)" />}
              {p.mine != null && <circle cx={xAt(i)} cy={yAt(p.mine)} r="4" fill="var(--background)" stroke="var(--primary)" strokeWidth="2.5" />}
              <circle
                cx={xAt(i)}
                cy={y}
                r="22"
                fill="transparent"
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={p.label}
                aria-pressed={picked === p.id}
                onClick={() => setPicked(p.id)}
                onPointerDown={() => setPicked(p.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setPicked(p.id);
                  }
                }}
              />
            </g>
          );
        })}
      </svg>
      <p className="mt-2 min-h-11 text-base font-medium text-primary" aria-live="polite">
        {chosen ? chosen.label : ""}
      </p>
    </div>
  );
}
