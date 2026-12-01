import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Award } from "lucide-react";
import { useView } from "@/lib/app-state";
import { PaperFilter } from "@/components/paper-filter";
import { AssessmentName, Empty, PageHeader, Section, fmt, tableCls } from "@/components/portal";
import { ScoreTimeline } from "@/components/score-timeline";
import { paperGroup, visiblePapers, type MarkFocus } from "@/lib/paper-filter";
import { NonDataState, StudentClassPicker, type StudentView, type TeacherView } from "@/components/view-states";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard · HLC Grading Portal" }, { name: "description", content: "Your own paper scores, the paper totals, and a timeline against the class average." }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const q = useView();
  if (q.isPending) return <><PageHeader title="Dashboard" /><Empty>Loading…</Empty></>;
  if (q.isError) return <><PageHeader title="Dashboard" /><Empty>Could not load the dashboard. Please refresh.</Empty></>;
  const v = q.data;
  if (v.role === "teacher") return <TeacherDashboard v={v} />;
  if (v.role === "student") return <PersonalDashboard v={v} />;
  return <><PageHeader title="Dashboard" /><NonDataState v={v} /></>;
}

const label = (c: { name: string; term: string }) => `${c.name} ${c.term}`;

function TeacherDashboard({ v }: { v: TeacherView }) {
  const quizzes = v.absence.some((row) => row.absent + row.sat > 0) || v.sq.length + v.cq.length > 0;
  return (
    <div className="space-y-6">
      <PageHeader title={`Dashboard · ${v.cls.name} ${v.cls.term}`} subtitle="Absence and the continuous mark. Choose a student above to open that student's own dashboard." />
      <Section title="Absence and continuous mark" note="A paper not entered yet is not an absence. Under half the continuous-assessment marks, the absence is red and the continuous mark is Absent.">
        {v.absence.length === 0 ? <Empty>No students yet.</Empty> : !quizzes && v.absence.every((row) => row.continuous.counted === 0) ? <Empty>No continuous assessment yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead>
                <tr>
                  <th className="w-16">No.</th>
                  <th>Name</th>
                  <th className="w-36 text-right">Quiz absence</th>
                  <th className="w-44 text-right">Continuous absence</th>
                  <th className="w-40 text-right">Continuous mark</th>
                </tr>
              </thead>
              <tbody>
                {v.absence.map((row) => {
                  const counted = row.absent + row.sat;
                  const mark = row.continuous;
                  const missed = mark.counted - mark.sat;
                  const countLabel = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1);
                  return (
                    <tr key={row.studentId}>
                      <td className="text-muted-foreground">{row.classNumber}</td>
                      <td className="font-medium">{row.name}</td>
                      <td className="text-right text-muted-foreground">{counted === 0 ? "—" : `${row.absent} of ${counted}`}</td>
                      <td className={cn("text-right font-medium", mark.underHalf ? "font-semibold text-red-700" : mark.absencePct != null && mark.absencePct > 0 && "text-warning")}>
                        {mark.absencePct == null ? "—" : <><span className={mark.underHalf ? "rounded bg-red-50 px-1.5 py-0.5" : ""}>{fmt(mark.absencePct)}%</span><span className={cn("mt-0.5 block text-xs font-normal", mark.underHalf ? "text-red-700" : "text-muted-foreground")}>{countLabel(missed)} of {countLabel(mark.counted)} missed</span></>}
                      </td>
                      <td className={cn("text-right font-medium", mark.underHalf && "font-semibold text-red-700")}>{mark.underHalf ? "Absent" : fmt(mark.a2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

function formatDate(iso: string | null) {
  if (!iso) return "—";
  const [year, month, day] = iso.split("-");
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function PersonalDashboard({ v }: { v: StudentView }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [focus, setFocus] = useState<MarkFocus>("all");
  const topIds = new Set([...v.sq, ...v.cq].filter((quiz) => quiz.top3.some((place) => place.isMe)).map((quiz) => quiz.id));
  const shown = visiblePapers(v.papers.map((paper) => ({ ...paper, group: paperGroup(paper.kind), top3: topIds.has(paper.id) })), selected, focus);
  const mark = (p: StudentView["papers"][number]) => {
    if (p.absent) return "ABS";
    if (p.kind === "HW") return p.grade ?? "—";
    return p.score == null ? "—" : String(p.score);
  };
  return (
    <div className="space-y-6">
      <PageHeader title={`Hello, ${v.me.name}`} subtitle={`${v.me.class_label} · No. ${v.me.class_number} · ${label(v.cls)}`} actions={<StudentClassPicker v={v} />} />
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)]">
        <div className="rounded-lg border bg-accent p-5">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="text-sm text-muted-foreground">The mark that will appear on the report card</div>
              <div className="mt-2 font-serif text-5xl font-semibold">{fmt(v.websams.overall)}</div>
              <p className="mt-2 text-sm text-muted-foreground">Out of 200.</p>
            </div>
            <dl className="grid min-w-[16rem] flex-1 grid-cols-3 gap-3">
              {([
                ["A1", "Term test", v.websams.a1, true],
                ["A2", "Continuous work", v.websams.a2, false],
                ["A3", "Final exam", v.websams.a3, true],
              ] as const).map(([code, name, value, pendingWhenBlank]) => {
                const pending = pendingWhenBlank && value == null;
                return (
                  <div key={code}>
                    <dt className="text-sm font-medium">{code}</dt>
                    <dd className="text-xs text-muted-foreground">{name}</dd>
                    <dd className={pending ? "mt-1 text-sm leading-5 text-muted-foreground" : "mt-1 font-serif text-2xl font-semibold"}>{pending ? "Not yet available" : fmt(value)}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        </div>
        <div className="rounded-lg border bg-card p-5">
          <div className="flex items-center gap-2"><Award className="size-5 text-gold" /><h2 className="font-semibold">Performance</h2></div>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[["Homework A", v.card.hwA], ["SQ top 3", v.card.sq], ["CQ top 3", v.card.cq]].map(([l, x]) => (
              <div key={l as string} className="rounded-md bg-muted p-3"><dd className="font-serif text-3xl font-semibold">{x}</dd><dt className="mt-1 text-xs text-muted-foreground">{l}</dt></div>
            ))}
          </dl>
        </div>
      </section>
      <PaperFilter selected={selected} onSelected={setSelected} focus={focus} onFocus={setFocus} hint="The report card mark and the performance counts stay for the whole term." />
      <Section title="Marks" note="Homework, quizzes and papers, oldest first. Homework shows the grade. A paper shows the score and its total.">
        {v.papers.length === 0 ? <Empty>No work yet.</Empty> : shown.length === 0 ? <Empty>No papers match this choice.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead><tr><th className="w-32">Date</th><th>Work</th><th className="w-28 text-right">Score</th><th className="w-28 text-right">Total</th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td className="text-muted-foreground">{formatDate(p.givenOn)}</td>
                    <td><AssessmentName name={p.title} kind={p.kind} /></td>
                    <td className="text-right font-medium">{mark(p)}</td>
                    <td className="text-right text-muted-foreground">{p.total == null ? "—" : p.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <Section title="Across the term" note="Oldest first. Your percentage and the class average. Other students' scores stay hidden.">
        {shown.length === 0 ? <Empty>No papers match this choice.</Empty> : (
          <ScoreTimeline points={shown.map((p) => ({ id: p.id, label: p.givenOn ? `${formatDate(p.givenOn).replace(/ \d{4}$/, "")} ${p.title}` : p.title, mine: typeof p.pct === "number" ? p.pct : null, average: p.average }))} />
        )}
      </Section>
    </div>
  );
}
