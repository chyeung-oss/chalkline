import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useView } from "@/lib/app-state";
import { PaperFilter } from "@/components/paper-filter";
import { AssessmentName, Empty, PageHeader, RankBadge, Section, fmt, tableCls } from "@/components/portal";
import { NonDataState, StudentPageHeading, StudentWelcome, type StudentView, type TeacherView } from "@/components/view-states";
import { paperGroup, visiblePapers } from "@/lib/paper-filter";
import { KIND_LABEL, type Kind } from "@/lib/scoring";
import { PortraitMark, boardPortrait, useListedPortraits, useStudentScreenPortrait, type BoardPicture } from "@/components/student-portrait";
import { HonorsArt, HonorsEmptyArt } from "@/components/page-art";
import { GuideNote } from "@/components/guide-note";
import { HowToUse } from "@/components/how-to-use";
import { GuideProvider, useGuide } from "@/lib/guide-state";
import { CountMark, CountNumber } from "@/components/count-mark";
import { pageMotionAllowed } from "@/lib/visit-motion";
import { percentScoreEffect } from "@/lib/paper-effect";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/honors")({
  head: () => ({ meta: [{ title: "Honors, HLC Grading Portal" }, { name: "description", content: "Ranking, placement, and the top three on each quiz." }] }),
  component: HonorsPage,
});

type Stat = { n: number; mean: number | null; sd: number | null; fail: number; absent: number };
type Top = { rank: number; name: string; isMe?: boolean; pct?: number; studentNumber?: string | null };

function Board({ rows, note, portraitFor, illustrated, play = false, glowFirst = false }: { rows: { rank: number; name: string; sq: number; cq: number; isMe?: boolean; studentId?: string; studentNumber?: string | null }[]; note?: string; portraitFor?: (row: { rank: number; isMe?: boolean; studentId?: string; studentNumber?: string | null }) => BoardPicture | null; illustrated?: boolean; play?: boolean; glowFirst?: boolean }) {
  const top = rows.filter((r) => r.rank <= 3);
  return (
    <div data-guide="leaderboard">
    <Section title="Quizzes leaderboard" {...(note ? { note } : {})}>
      {top.length === 0 ? <Empty {...(illustrated ? { art: <HonorsEmptyArt /> } : {})}>No placements yet.</Empty> : (
        <ol>
          {top.map((r, i) => (
            <li key={i} className={cn("flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 border-b py-4 last:border-b-0", r.rank === 1 && "border-l-4 border-l-primary pl-4", r.isMe && "text-primary")}>
              <RankBadge rank={r.rank} />
              <PortraitMark {...(portraitFor?.(r) ?? { src: null })} />
              <span className={cn("min-w-0 flex-1 basis-40 text-base", r.rank === 1 ? "font-semibold" : "font-medium", glowFirst && r.rank === 1 && "first-aura")}>{r.name}{r.isMe ? " (you)" : ""}</span>
              <span className="min-w-16 text-right">
                <span className="block font-serif text-3xl font-semibold leading-none"><CountNumber value={r.cq} play={play} /></span>
                <span className="text-sm text-muted-foreground">Chapter</span>
              </span>
              <span className="min-w-16 text-right">
                <span className="block font-serif text-3xl font-semibold leading-none"><CountNumber value={r.sq} play={play} /></span>
                <span className="text-sm text-muted-foreground">Section</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
    <GuideNote target="leaderboard" />
    </div>
  );
}

function StatsTable({ rows }: { rows: { id: string; title: string; kind: Kind; stats: Stat }[] }) {
  if (rows.length === 0) return <Empty>No papers yet.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className={tableCls}>
        <thead>
          <tr>
            <th>Paper</th>
            <th className="text-right">Mean</th>
            <th className="text-right">SD</th>
            <th className="text-right">Sat</th>
            <th className="text-right">Fail</th>
            <th className="text-right">Absent</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td><AssessmentName name={p.title} kind={p.kind} /></td>
              <td className="text-right font-medium">{p.stats.mean == null ? "—" : `${fmt(p.stats.mean)}%`}</td>
              <td className="text-right">{fmt(p.stats.sd)}</td>
              <td className="text-right">{p.stats.n}</td>
              <td className={cn("text-right", p.stats.fail > 0 && "font-medium text-destructive")}>{p.stats.fail}</td>
              <td className={cn("text-right", p.stats.absent > 0 && "font-medium text-warning")}>{p.stats.absent}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PercentMark({ pct, play }: { pct: number; play: boolean }) {
  const effect = percentScoreEffect(pct);
  const counted = <><CountMark value={pct} play={play} />%</>;
  if (!effect) return <span className="font-serif text-xl font-semibold">{counted}</span>;
  const tone = effect === "full" ? "score-full" : effect === "low" ? "score-low" : "score-glow";
  return <span className={cn("font-serif text-xl font-semibold", tone)}>{counted}</span>;
}

function QuizCards({ quizzes, portraitFor, glowFirst = false, play = false }: { quizzes: { id: string; title: string; kind: Kind; stats: Stat; top3: Top[] }[]; portraitFor?: (place: Top) => BoardPicture | null; glowFirst?: boolean; play?: boolean }) {
  if (quizzes.length === 0) return <Empty>No quizzes yet.</Empty>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {quizzes.map((q) => (
        <article key={q.id} className="rounded-2xl border bg-background p-4">
          <AssessmentName name={q.title} kind={q.kind} />
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {[["Mean", q.stats.mean == null ? "—" : `${fmt(q.stats.mean)}%`], ["SD", fmt(q.stats.sd)], ["Sat", q.stats.n], ["Fail", q.stats.fail], ["Absent", q.stats.absent]].map(([l, x]) => (
              <div key={String(l)}>
                <dt className="text-muted-foreground">{l}</dt>
                <dd className="font-medium tabular-nums">{x}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-5 font-serif text-2xl font-semibold">Top three</h3>
          {q.top3.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nobody at 50% or above yet.</p> : (
            <ol className="mt-3">
              {q.top3.map((p, i) => (
                <li key={i} className={cn("flex min-h-11 items-center gap-3 border-b py-2 text-base last:border-b-0", p.isMe && "text-primary")}>
                  <RankBadge rank={p.rank} />
                  {portraitFor ? <PortraitMark {...(portraitFor(p) ?? { src: null })} /> : null}
                  <span className={cn("min-w-0 flex-1", p.rank === 1 && "font-semibold", glowFirst && p.rank === 1 && "first-aura")}>{p.name}{p.isMe ? " (you)" : ""}</span>
                  {p.pct != null && <PercentMark pct={p.pct} play={play} />}
                </li>
              ))}
            </ol>
          )}
        </article>
      ))}
    </div>
  );
}

const EXAM: Kind[] = ["TERM", "MOCK", "FINAL1", "FINAL2"];

function HonorsPage() {
  const q = useView();
  if (q.isPending) return <><PageHeader title="Honors" /><Empty>Loading…</Empty></>;
  if (q.isError) return <><PageHeader title="Honors" /><Empty>Could not load honors. Please refresh.</Empty></>;
  const v = q.data;
  if (v.role === "teacher") return <TeacherHonors v={v} />;
  if (v.role === "student") return <StudentHonors v={v} />;
  return <><PageHeader title="Honors" /><NonDataState v={v} /></>;
}

function TeacherHonors({ v }: { v: TeacherView }) {
  const portraits = useListedPortraits(v.cls.id);
  const exams = v.major.filter((m) => EXAM.includes(m.kind));
  const quizzes = [...v.sq, ...v.cq];
  const lead = v.improvement.rows[0];
  const [play] = useState(() => pageMotionAllowed());
  const portraitFor = (row: { studentId?: string; studentNumber?: string | null }) => boardPortrait({
    portraits: portraits.data,
    studentNumber: row.studentNumber ?? v.students.find((student) => student.id === row.studentId)?.student_number,
    isMe: false,
    mine: undefined,
  });
  return (
    <div className="page-open student-play space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Honors" subtitle={`${v.cls.name} ${v.cls.term}. The ranking, the top three, and the best improvement. Exam papers are at the bottom.`} />
        <HonorsArt className="mb-6" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Board illustrated play={play} glowFirst rows={v.board} note="A chapter quiz in the top three counts for 3. A section quiz counts for 2." portraitFor={portraitFor} />
        <Section title="Best improvement" note={v.improvement.prev ? `From ${v.improvement.prev} to ${v.improvement.last}.` : "Needs two chapter quizzes"}>
          {!v.improvement.prev || !lead ? <Empty art={<HonorsEmptyArt />}>{v.improvement.prev ? "No students with both scores yet." : "Needs at least two chapter quizzes with scores."}</Empty> : (
            <div>
              <div className="border-l-4 border-primary px-4 py-2">
                <p className="font-serif text-5xl font-semibold leading-none text-primary">{lead.delta > 0 ? "+" : ""}<CountMark value={lead.delta} play={play} />%</p>
                <p className="mt-2 text-base font-semibold">{lead.name}</p>
                <p className="text-sm text-muted-foreground"><CountMark value={lead.from} play={play} />% to <CountMark value={lead.to} play={play} />%</p>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className={tableCls}>
                  <thead><tr><th>Name</th><th className="text-right">From</th><th className="text-right">To</th><th className="text-right">Change</th></tr></thead>
                  <tbody>{v.improvement.rows.slice(0, 8).map((r, i) => (
                    <tr key={r.studentId} className={i === 0 ? "bg-accent/60" : ""}>
                      <td className="font-medium">{r.name}</td>
                      <td className="text-right"><CountMark value={r.from} play={play} />%</td>
                      <td className="text-right"><CountMark value={r.to} play={play} />%</td>
                      <td className={cn("text-right font-semibold", r.delta > 0 ? "text-success" : r.delta < 0 && "text-destructive")}>{r.delta > 0 ? "+" : ""}<CountMark value={r.delta} play={play} />%</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}
        </Section>
      </div>
      <Section title="Quizzes" note={`${KIND_LABEL.SQ} and ${KIND_LABEL.CQ}. The top three includes ties at the cutoff, and a mark of at least 50%.`}>
        <QuizCards glowFirst play={play} quizzes={quizzes} portraitFor={portraitFor} />
      </Section>
      <Section title="Exam papers" note="Mean and spread. Fail is under 50%.">
        <StatsTable rows={exams} />
      </Section>
    </div>
  );
}

function StudentHonors({ v }: { v: StudentView }) {
  return (
    <GuideProvider page="honors">
      <StudentHonorsBody v={v} />
    </GuideProvider>
  );
}

function StudentHonorsBody({ v }: { v: StudentView }) {
  const portrait = useStudentScreenPortrait(v.me.student_number);
  const portraits = useListedPortraits(v.cls.id);
  const [play] = useState(() => pageMotionAllowed());
  const [selected, setSelected] = useState<string[]>([]);
  const [mine, setMine] = useState(false);
  const guide = useGuide();
  const papers = useRef<HTMLDivElement>(null);
  const listed = v.papers.filter((p) => p.kind !== "HW");
  const shown = new Set(visiblePapers(listed.map((p) => ({ ...p, group: paperGroup(p.kind) })), selected).map((p) => p.id));
  const exams = listed.filter((p) => EXAM.includes(p.kind) && shown.has(p.id));
  const byId = new Map(v.papers.map((p) => [p.id, p]));
  const placed = [...v.sq, ...v.cq].filter((quiz) => quiz.top3.some((place) => place.isMe));
  const quizzes = (mine ? placed : [...v.sq, ...v.cq]).filter((quiz) => shown.has(quiz.id)).map((quiz) => ({
    ...quiz,
    stats: byId.get(quiz.id)?.stats ?? { n: 0, mean: null, sd: null, fail: 0, absent: 0 },
    top3: quiz.top3.map((place) => ({ rank: place.rank, name: place.name, isMe: place.isMe, studentNumber: place.studentNumber })),
  }));
  useEffect(() => {
    if (!mine) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    papers.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [mine]);
  return (
    <div className="page-open student-play space-y-6">
      <StudentWelcome v={v} />
      <div className="flex justify-end">
        <HowToUse page="honors" />
      </div>
      <StudentPageHeading title="Honors" subtitle={`${v.cls.name} ${v.cls.term}. The quizzes leaderboard, then the top three on each quiz.`} art={<HonorsArt className="mb-6" />} />
      <Board illustrated play={play} glowFirst rows={v.board} portraitFor={(row) => boardPortrait({ portraits: portraits.data, studentNumber: row.studentNumber, isMe: !!row.isMe, mine: portrait.data })} />
      <div data-guide="your-top-three">
      <PaperFilter selected={selected} onSelected={setSelected} hint={mine ? "Showing the quizzes where you placed." : "The quizzes leaderboard stays for the whole term."} trailing={{ label: "Your top three", pressed: mine, onClick: () => setMine((on) => !on) }} />
      <GuideNote target="your-top-three" />
      </div>
      <div ref={papers} data-guide="quiz-cards">
        <Section title={mine ? "Your top three" : "Quizzes"} note="The top three names. Scores of other students are not shown.">
          {quizzes.length === 0 ? <Empty art={<HonorsEmptyArt />}>{mine && placed.length === 0 ? "You have no top-three place yet." : listed.some((p) => p.kind === "SQ" || p.kind === "CQ") ? "No quizzes match this choice." : "No quizzes yet."}</Empty> : <QuizCards glowFirst quizzes={quizzes} portraitFor={(place) => boardPortrait({ portraits: portraits.data, studentNumber: place.studentNumber, isMe: !!place.isMe, mine: portrait.data })} />}
        </Section>
        <GuideNote target="quiz-cards" />
      </div>
      {(!mine || guide?.open) && (
        <div data-guide="exam-papers">
        <Section title="Exam papers" note="Class figures only. Individual scores stay on your dashboard.">
          {listed.some((p) => EXAM.includes(p.kind)) && exams.length === 0 ? <Empty>No exam papers match this choice.</Empty> : <StatsTable rows={exams} />}
        </Section>
        <GuideNote target="exam-papers" />
        </div>
      )}
    </div>
  );
}
