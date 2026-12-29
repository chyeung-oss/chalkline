import { useState, type ReactNode } from "react";
import { CountMark } from "@/components/count-mark";
import { GuideNote } from "@/components/guide-note";
import { HowToUse } from "@/components/how-to-use";
import { GuideProvider } from "@/lib/guide-state";
import { HonorCounts } from "@/components/honor-counts";
import { ReportCardArt } from "@/components/page-art";
import { PassLine } from "@/components/pass-line";
import { PortraitMark, boardPortrait, useListedPortraits, useStudentScreenPortrait, type ListedPortrait } from "@/components/student-portrait";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useView } from "@/lib/app-state";
import { approveCorrection, deleteCorrectionPhoto, previewCorrectionRow, setCorrectionExcuses, setCorrectionReview } from "@/lib/grading.functions";
import { copyColumnHandlers } from "@/components/copy-column";
import { PaperFilter } from "@/components/paper-filter";
import { Empty, PageHeader, Section, fmt, placeWord, tableCls } from "@/components/portal";
import { ScoreCard } from "@/components/score-card";
import { ScoreTimeline } from "@/components/score-timeline";
import { DASHBOARD_PAPER_GROUPS, paperGroup, visiblePapers, type MarkFocus } from "@/lib/paper-filter";
import { chartLabel, compareClassRoster, homeworkLetter, rankingPartText, recentImprovement, teacherOverallOrder, topOverallPlaces } from "@/lib/scoring";
import { NonDataState, StudentPageHeading, StudentWelcome, type StudentView, type TeacherView } from "@/components/view-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pageMotionAllowed } from "@/lib/visit-motion";
import { rankingScoreEffect } from "@/lib/paper-effect";
import { lastOnlineText } from "@/lib/last-online";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard, HLC Grading Portal" }, { name: "description", content: "Your own paper scores, the paper totals, and a timeline against the class average." }] }),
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

function RankingMark({ value, missing, play }: { value: number | null; missing: "pending" | "blank"; play: boolean }) {
  const text = rankingPartText(value, missing);
  const effect = rankingScoreEffect(value);
  const counted = value == null ? text : <CountMark value={value} play={play} />;
  if (!effect) return <>{counted}</>;
  const tone = effect === "full" ? "score-full" : effect === "low" ? "score-low" : "score-glow";
  return <span className={tone}>{counted}</span>;
}

function TeacherName({
  name,
  studentNumber,
  portraits,
}: {
  name: string;
  studentNumber?: string | null | undefined;
  portraits: ListedPortrait[] | undefined;
}) {
  return (
    <span className="inline-flex items-center gap-3">
      <PortraitMark {...(boardPortrait({ portraits, studentNumber, isMe: false, mine: undefined }) ?? { src: null })} />
      <span className="min-w-0">{name}</span>
    </span>
  );
}

function TeacherDashboard({ v }: { v: TeacherView }) {
  const quizzes = v.absence.some((row) => row.absent + row.sat > 0) || v.sq.length + v.cq.length > 0;
  const overall = teacherOverallOrder(v.students, v.websams);
  const lastSeen = new Map(v.students.map((student) => [student.id, student.last_seen_at ?? null]));
  const numbers = new Map(v.students.map((student) => [student.id, student.student_number]));
  const listed = useListedPortraits(v.cls.id);
  const [play] = useState(() => pageMotionAllowed());
  return (
    <div className="page-open student-play space-y-6">
      <PageHeader title="Dashboard" subtitle={`${v.cls.name} ${v.cls.term}. The report-card ranking, lowest first, then absence and the continuous mark. Choose a student above to open that student's own dashboard.`} />
      <Section title="Overall ranking" note="Every real student, lowest overall first. Last online is Hong Kong time. A1, A2, A3, and Overall are each out of 200. Select one of those columns to copy only its values.">
        {overall.length === 0 ? <Empty>No students yet.</Empty> : (
          <TeacherRankingTable
            play={play}
            lastSeen={lastSeen}
            numbers={numbers}
            portraits={listed.data}
            rows={overall}
          />
        )}
      </Section>
      <CorrectionExcuses v={v} portraits={listed.data} />
      <Section title="HES detention" note="A deadline with no photo, a blank photo, the unmarked original, or a photo that does not correct the marked mistakes.">
        {v.hes.length === 0 ? <Empty>No student is on the HES list.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead><tr><th className="w-24">No.</th><th>Name</th><th>Papers</th></tr></thead>
              <tbody>
                {v.hes.map((row) => (
                  <tr key={row.studentId}>
                    <td className="text-muted-foreground">{row.classLabel} {row.classNumber}</td>
                    <td className="font-medium"><TeacherName name={row.name} studentNumber={numbers.get(row.studentId)} portraits={listed.data} /></td>
                    <td>
                      <ul>
                        {row.papers.map((paper) => (
                          <li key={paper.assessmentId} className="border-b py-2 last:border-b-0">
                            <span className="font-medium">{paper.title}</span>
                            <span className="text-muted-foreground"> {formatDate(paper.due)}</span>
                            <span className="mt-1 block">{paper.line}</span>
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <CorrectionPhotos photos={v.correctionPhotos} numbers={numbers} portraits={listed.data} />
      <Section title="Absence and continuous mark" note="A paper not entered yet is not an absence. Under half the continuous-assessment marks, the absence is red and the continuous mark is Absent. Last online is Hong Kong time.">
        {v.absence.length === 0 ? <Empty>No students yet.</Empty> : !quizzes && v.absence.every((row) => row.continuous.counted === 0) ? <Empty>No continuous assessment yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead>
                <tr>
                  <th className="w-24">No.</th>
                  <th>Name</th>
                  <th>Last online</th>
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
                  const countLabel = (n: number) => fmt(n);
                  return (
                    <tr key={row.studentId}>
                      <td className="text-muted-foreground">{row.classLabel} {row.classNumber}</td>
                      <td className="font-medium"><TeacherName name={row.name} studentNumber={numbers.get(row.studentId)} portraits={listed.data} /></td>
                      <td className="text-sm text-muted-foreground">{lastOnlineText(row.lastSeenAt)}</td>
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

function RankingScoreCell({ label, values, children }: { label: string; values: readonly string[]; children: ReactNode }) {
  const copy = copyColumnHandlers(values);
  return (
    <td
      className="cursor-copy text-right font-medium tabular-nums"
      onPointerDown={copy.onPointerDown}
      onCopy={copy.onCopy}
      aria-label={label}
    >
      <span className="inline-flex min-h-8 items-center justify-end">{children}</span>
    </td>
  );
}

export function TeacherRankingTable({
  rows,
  lastSeen,
  numbers,
  portraits,
  play,
}: {
  rows: ReturnType<typeof teacherOverallOrder>;
  lastSeen: Map<string, string | null>;
  numbers: Map<string, string>;
  portraits: ListedPortrait[] | undefined;
  play: boolean;
}) {
  const columns = [
    { label: "A1", missing: "pending" as const, pick: (row: (typeof rows)[number]) => row.a1 },
    { label: "A2", missing: "pending" as const, pick: (row: (typeof rows)[number]) => row.a2 },
    { label: "A3", missing: "pending" as const, pick: (row: (typeof rows)[number]) => row.a3 },
    { label: "Overall", missing: "blank" as const, pick: (row: (typeof rows)[number]) => row.overall },
  ];
  return (
    <div className="overflow-x-auto">
      <table className={`${tableCls} min-w-[72rem]`}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Last online</th>
            <th>Class</th>
            <th className="text-right">Class number</th>
            {columns.map((column) => {
              const values = rows.map((row) => rankingPartText(column.pick(row), column.missing));
              const copy = copyColumnHandlers(values);
              return (
                <th
                  key={column.label}
                  className="cursor-copy text-right"
                  onPointerDown={copy.onPointerDown}
                  onCopy={copy.onCopy}
                >
                  {column.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.studentId} className="align-middle">
              <td className="font-medium"><TeacherName name={row.name} studentNumber={numbers.get(row.studentId)} portraits={portraits} /></td>
              <td className="text-sm text-muted-foreground">{lastOnlineText(lastSeen.get(row.studentId))}</td>
              <td>{row.classLabel}</td>
              <td className="text-right tabular-nums">{row.classNumber}</td>
              {columns.map((column) => {
                const values = rows.map((item) => rankingPartText(column.pick(item), column.missing));
                return (
                  <RankingScoreCell key={column.label} label={column.label} values={values}>
                    <RankingMark value={column.pick(row)} missing={column.missing} play={play} />
                  </RankingScoreCell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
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
  const portrait = useStudentScreenPortrait(v.me.student_number);
  const listed = useListedPortraits(v.cls.id);
  const [play] = useState(() => pageMotionAllowed());
  const topIds = new Set([...v.sq, ...v.cq].filter((quiz) => quiz.top3.some((place) => place.isMe)).map((quiz) => quiz.id));
  const shown = visiblePapers(v.papers.map((paper) => ({ ...paper, group: paperGroup(paper.kind), top3: topIds.has(paper.id) })), selected, focus);
  const mark = (p: StudentView["papers"][number]) => {
    if (p.absent) return "ABS";
    if (p.kind === "HW") return homeworkLetter(p.grade, p.absent);
    return p.score == null ? "—" : String(p.score);
  };
  return (
    <GuideProvider page="dashboard">
    <div className="page-open student-play space-y-6">
      <StudentWelcome v={v} />
      <div className="flex justify-end">
        <HowToUse page="dashboard" />
      </div>
      <StudentPageHeading title="My dashboard" subtitle={`${v.cls.name} ${v.cls.term}`} art={<ReportCardArt className="mb-6 h-20 w-28" />} />
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)]">
        <div data-guide="report-card" className={cn("flex flex-col rounded-2xl border-l-4 border-primary bg-card px-5 py-6", play ? "report-glow" : "report-glow-still")}>
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted-foreground">The mark that will appear on the report card</p>
              <p className="mt-2 font-serif text-6xl font-semibold leading-none text-primary"><CountMark value={v.websams.overall} play={play} /></p>
              <p className="mt-2 text-sm text-muted-foreground">Out of 200.</p>
            </div>
            <ReportCardArt className="mt-1 hidden sm:block" />
          </div>
          <div className="mt-3 sm:hidden">
            <ReportCardArt className="h-20 w-16" />
          </div>
          <GuideNote target="report-card" />
          <dl data-guide="report-parts" className="mt-3 grid grid-cols-3 gap-3 border-t pt-3">
            {([
              ["A1", v.websams.a1, true],
              ["A2", v.websams.a2, false],
              ["A3", v.websams.a3, true],
            ] as const).map(([code, value, pendingWhenBlank]) => {
              const pending = pendingWhenBlank && value == null;
              return (
                <div key={code}>
                  <dt className="text-sm font-medium leading-5">{code}</dt>
                  <dd className="text-sm leading-5 text-muted-foreground">out of 200</dd>
                  <dd className={pending ? "mt-0.5 text-sm leading-5 text-muted-foreground" : "mt-0.5 font-serif text-2xl font-semibold leading-none"}>{pending ? <CountMark value={null} play={false} missing="Not yet available" /> : <CountMark value={value} play={play} />}</dd>
                </div>
              );
            })}
          </dl>
          <GuideNote target="report-parts" />
          <PassLine name={v.me.name} a1={v.websams.a1} a2={v.websams.a2} a3={v.websams.a3} />
          <HonorCounts sq={v.card.sq} cq={v.card.cq} hwA={v.card.hwA} />
        </div>
        <div data-guide="overall-ranking" className="rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">Overall ranking</h2>
          <p className="mt-3 font-serif text-5xl font-semibold leading-none text-primary">{v.card.rank == null ? "—" : <span className={play ? "rank-rise" : undefined}>{placeWord(v.card.rank)}</span>}</p>
          <p className="mt-2 text-sm text-muted-foreground">{v.card.rank == null ? "Not available" : "From the report card mark, out of 200."}</p>
          <GuideNote target="overall-ranking" />
          {topOverallPlaces(v.overallBoard).length > 0 && (
            <ol data-guide="ranking-list" className="mt-4 border-t">
              {topOverallPlaces(v.overallBoard).map((row, index) => (
                <li key={`${row.rank}-${row.name}-${index}`} className={cn("flex min-h-11 items-center gap-3 border-b py-2 text-sm last:border-b-0", row.isMe && "font-semibold text-primary")}>
                  <span className="w-8 tabular-nums text-muted-foreground">{row.rank}</span>
                  <PortraitMark {...(boardPortrait({ portraits: listed.data, studentNumber: row.studentNumber, isMe: row.isMe, mine: portrait.data }) ?? { src: null })} />
                  <span className="min-w-0 flex-1">{row.name}{row.isMe ? " (you)" : ""}</span>
                </li>
              ))}
            </ol>
          )}
          <GuideNote target="ranking-list" />
        </div>
      </section>
      <div data-guide="term-chart">
      <Section title="Across the term" note="Oldest first. Your percentage and the class average. Other students' scores stay hidden.">
        <div className="mb-4 space-y-1 text-base">
          <p>{recentImprovement(v.papers, "SQ")}</p>
          <p>{recentImprovement(v.papers, "CQ")}</p>
        </div>
        {shown.length === 0 ? <Empty>No papers match this choice.</Empty> : (
          <ScoreTimeline draw={play} points={shown.map((p) => ({ id: p.id, label: chartLabel(p.title), mine: typeof p.pct === "number" ? p.pct : null, average: p.average }))} />
        )}
      </Section>
      <GuideNote target="term-chart" />
      </div>
      <PaperFilter groups={DASHBOARD_PAPER_GROUPS} selected={selected} onSelected={setSelected} focus={focus} onFocus={setFocus} hint="The report card mark and your ranking stay for the whole term." />
      <div data-guide="marks-table">
      <Section title="Marks" note="Each paper shows your mark in a circle, the total beside it, and the class Low, Mean, and High. Homework shows the letter entered for you, and the class Low, Mean, and High as letters. A blank homework is not yet entered. Other students' marks stay hidden.">
        {v.papers.length === 0 ? <Empty>No work yet.</Empty> : shown.length === 0 ? <Empty>No papers match this choice.</Empty> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {shown.map((p) => (
              <ScoreCard key={p.id} paper={p} date={formatDate(p.givenOn)} mark={mark(p)} />
            ))}
          </div>
        )}
      </Section>
      <GuideNote target="marks-table" />
      </div>
    </div>
    </GuideProvider>
  );
}

function CorrectionExcuses({ v, portraits }: { v: TeacherView; portraits: ListedPortrait[] | undefined }) {
  const qc = useQueryClient();
  const save = useServerFn(setCorrectionExcuses);
  const [paperId, setPaperId] = useState(v.correctionPapers[0]?.id ?? "");
  const [picked, setPicked] = useState<string[]>([]);
  const paper = v.correctionPapers.find((item) => item.id === paperId) ?? v.correctionPapers[0];
  const roster = [...v.students].sort(compareClassRoster);
  const excused = new Set(v.excuses.filter((row) => row.assessmentId === paper?.id).map((row) => row.studentId));
  const change = useMutation({
    mutationFn: (input: { studentIds: string[]; excused: boolean }) => save({ data: { assessmentId: paper!.id, studentIds: input.studentIds, excused: input.excused } }),
    onSuccess: () => {
      setPicked([]);
      void qc.invalidateQueries({ queryKey: ["view"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save that excuse"),
  });
  const toggle = (id: string, on: boolean) => setPicked((current) => on ? [...new Set([...current, id])] : current.filter((item) => item !== id));
  return (
    <Section title="No correction needed" note="Tick students on one paper, or excuse the whole paper. They are not asked to upload, and they stay off the detention list for that paper.">
      {v.correctionPapers.length === 0 ? <Empty>No correction deadline yet.</Empty> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label htmlFor="excuse-paper" className="text-sm">Paper</label>
              <Select value={paper?.id ?? ""} onValueChange={(id) => { setPaperId(id); setPicked([]); }}>
                <SelectTrigger id="excuse-paper" className="h-11 w-72" aria-label="Paper"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {v.correctionPapers.map((item) => <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button type="button" disabled={!paper || picked.length === 0 || change.isPending} onClick={() => change.mutate({ studentIds: picked, excused: true })}>Excuse selected</Button>
            <Button type="button" variant="outline" disabled={!paper || roster.length === 0 || change.isPending} onClick={() => change.mutate({ studentIds: roster.map((student) => student.id), excused: true })}>Excuse the whole paper</Button>
            <Button type="button" variant="outline" disabled={!paper || picked.length === 0 || change.isPending} onClick={() => change.mutate({ studentIds: picked, excused: false })}>Clear selected</Button>
            <Button type="button" variant="outline" disabled={!paper || roster.length === 0 || change.isPending} onClick={() => change.mutate({ studentIds: roster.map((student) => student.id), excused: false })}>Clear the whole paper</Button>
          </div>
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {roster.map((student) => (
              <li key={student.id}>
                <label className="flex min-h-11 items-center gap-3 rounded-md px-2">
                  <Checkbox aria-label={`Excuse ${student.name}`} checked={picked.includes(student.id)} onCheckedChange={(on) => toggle(student.id, on === true)} />
                  <span className="w-14 text-muted-foreground">{student.class_label} {student.class_number}</span>
                  <TeacherName name={student.name} studentNumber={student.student_number} portraits={portraits} />
                  {excused.has(student.id) ? <span className="text-sm text-muted-foreground">No correction needed.</span> : null}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

const REVIEW_MARKS = ["red", "yellow", "green"] as const;

function markPhrase(mark: (typeof REVIEW_MARKS)[number]): string {
  if (mark === "green") return "No wrong mark, or every wrong mark is corrected.";
  if (mark === "yellow") return "Partly done.";
  return "Not done.";
}

function ColourMark({ mark }: { mark: (typeof REVIEW_MARKS)[number] }) {
  return <span role="img" aria-label={markPhrase(mark)} className={cn("inline-block size-4 shrink-0 rounded-full border", mark === "green" ? "bg-green-700" : mark === "yellow" ? "bg-amber-300" : "bg-red-700")} />;
}

function CorrectionPhotos({ photos, numbers, portraits }: { photos: TeacherView["correctionPhotos"]; numbers: Map<string, string>; portraits: ListedPortrait[] | undefined }) {
  const qc = useQueryClient();
  const setMark = useServerFn(setCorrectionReview);
  const approve = useServerFn(approveCorrection);
  const remove = useServerFn(deleteCorrectionPhoto);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["view"] });
  const mark = useMutation({
    mutationFn: (input: { assessmentId: string; studentId: string; page: number; mark: (typeof REVIEW_MARKS)[number] }) => setMark({ data: input }),
    onSuccess: refresh,
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save that review"),
  });
  const approval = useMutation({
    mutationFn: (input: { assessmentId: string; studentId: string; page: number }) => approve({ data: input }),
    onSuccess: refresh,
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not approve that page"),
  });
  const deletion = useMutation({
    mutationFn: (input: { assessmentId: string; studentId: string; page: number }) => remove({ data: input }),
    onSuccess: refresh,
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not delete the photo"),
  });
  const papers = new Map<string, Map<string, TeacherView["correctionPhotos"]>>();
  for (const photo of photos) {
    const students = papers.get(photo.assessmentId) ?? new Map<string, TeacherView["correctionPhotos"]>();
    students.set(photo.studentId, [...(students.get(photo.studentId) ?? []), photo]);
    papers.set(photo.assessmentId, students);
  }
  return (
    <Section title="Correction photos" note="Grouped by paper, then by student. Open a student to load a small preview. It grows when the pointer is over it. Approve a page, then you may delete the photo. Students do not see these marks.">
      {photos.length === 0 ? <Empty>No correction photos yet.</Empty> : [...papers.entries()].map(([, students]) => {
        const first = [...students.values()][0]?.[0];
        if (!first) return null;
        return (
          <div key={first.assessmentId} className="mt-6 first:mt-0">
            <h3 className="font-semibold">{first.title}</h3>
            <div className="mt-3 space-y-3">
              {[...students.values()].map((pages) => (
                <CorrectionStudent
                  key={`${pages[0]!.assessmentId}:${pages[0]!.studentId}`}
                  pages={pages}
                  studentNumber={numbers.get(pages[0]!.studentId)}
                  portraits={portraits}
                  markPending={mark.isPending}
                  approvalPending={approval.isPending}
                  deletionPending={deletion.isPending}
                  onMark={(photo, colour) => mark.mutate({ assessmentId: photo.assessmentId, studentId: photo.studentId, page: photo.page, mark: colour })}
                  onApprove={(photo) => approval.mutate({ assessmentId: photo.assessmentId, studentId: photo.studentId, page: photo.page })}
                  onDelete={(photo) => deletion.mutate({ assessmentId: photo.assessmentId, studentId: photo.studentId, page: photo.page })}
                />
              ))}
            </div>
          </div>
        );
      })}
    </Section>
  );
}

function CorrectionStudent({ pages, studentNumber, portraits, markPending, approvalPending, deletionPending, onMark, onApprove, onDelete }: {
  pages: TeacherView["correctionPhotos"];
  studentNumber?: string | null | undefined;
  portraits: ListedPortrait[] | undefined;
  markPending: boolean;
  approvalPending: boolean;
  deletionPending: boolean;
  onMark: (photo: TeacherView["correctionPhotos"][number], mark: (typeof REVIEW_MARKS)[number]) => void;
  onApprove: (photo: TeacherView["correctionPhotos"][number]) => void;
  onDelete: (photo: TeacherView["correctionPhotos"][number]) => void;
}) {
  const student = pages[0]!;
  const [open, setOpen] = useState(false);
  const [hoverPage, setHoverPage] = useState<number | null>(null);
  const load = useServerFn(previewCorrectionRow);
  const preview = useQuery({
    queryKey: ["correction-preview", student.assessmentId, student.studentId],
    queryFn: () => load({ data: { assessmentId: student.assessmentId, studentId: student.studentId } }),
    enabled: open,
  });
  const images = new Map((preview.data?.pages ?? []).map((page) => [page.page, page]));
  return (
    <div className="rounded-md border">
      <div className="flex flex-wrap items-center gap-3 p-3">
        <button type="button" aria-expanded={open} className="text-sm font-medium" onClick={() => setOpen((current) => !current)}>
          {student.classNumber}. <TeacherName name={student.name} studentNumber={studentNumber} portraits={portraits} />
        </button>
        {pages.map((photo) => (
          <div key={photo.page} className="flex items-center gap-2">
            <ColourMark mark={photo.mark} />
            <Button type="button" size="sm" disabled={photo.approved || approvalPending} onClick={() => onApprove(photo)}>{photo.approved ? "Approved" : "Approve"}</Button>
            {photo.approved ? <Button type="button" size="sm" variant="outline" disabled={deletionPending} onClick={() => onDelete(photo)}>Delete</Button> : null}
          </div>
        ))}
      </div>
      {open ? (
        <div className="border-t p-3">
          {preview.isPending ? <p className="text-sm text-muted-foreground">Loading the preview.</p> : null}
          {preview.isError ? <p className="text-sm text-muted-foreground">Preview unavailable.</p> : null}
          <div className="flex flex-wrap gap-4">
            {pages.map((photo) => {
              const file = images.get(photo.page);
              return (
                <div key={`open-${photo.page}`}>
                  {file ? (
                    <img
                      src={`data:${file.mime};base64,${file.image}`}
                      alt={`${photo.name}, page ${photo.page}`}
                      onMouseEnter={() => setHoverPage(photo.page)}
                      onMouseLeave={() => setHoverPage((current) => current === photo.page ? null : current)}
                      className={cn("cursor-zoom-in rounded border", hoverPage === photo.page ? "h-auto max-h-[80vh] w-auto max-w-2xl object-contain" : "h-16 w-12 object-cover")}
                    />
                  ) : preview.isPending ? null : <p className="text-sm text-muted-foreground">Preview unavailable.</p>}
                  <p className="mt-2 text-sm">Page {photo.page}</p>
                  <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Review ${photo.name}, page ${photo.page}`}>
                    {REVIEW_MARKS.map((colour) => (
                      <button
                        key={colour}
                        type="button"
                        aria-pressed={photo.mark === colour}
                        aria-label={markPhrase(colour)}
                        disabled={markPending}
                        onClick={() => onMark(photo, colour)}
                        className={cn("size-8 rounded-full border", colour === "green" ? "bg-green-700" : colour === "yellow" ? "bg-amber-300" : "bg-red-700", photo.mark === colour && "ring-2 ring-foreground ring-offset-2")}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{photo.mark === "green" ? "No wrong mark, or every wrong mark is corrected." : photo.mark === "yellow" ? "Partly done." : "Not done."}</p>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
