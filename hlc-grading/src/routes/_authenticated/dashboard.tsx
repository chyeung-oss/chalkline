import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAppState, useView } from "@/lib/app-state";
import { approveCorrection, deleteCorrectionPhoto, previewCorrectionRow, setCorrectionExcuses, setCorrectionReview, uploadCorrection } from "@/lib/grading.functions";
import { PaperFilter } from "@/components/paper-filter";
import { AssessmentName, Empty, PageHeader, Section, fmt, placeWord, tableCls } from "@/components/portal";
import { ScoreTimeline } from "@/components/score-timeline";
import { DASHBOARD_PAPER_GROUPS, paperGroup, visiblePapers, type MarkFocus } from "@/lib/paper-filter";
import { marksWorkbook, type MarkPart } from "@/lib/marks-workbook";
import { chartLabel, classAverageBeside, homeworkLetter, recentImprovement } from "@/lib/scoring";
import { NonDataState, StudentClassPicker, type StudentView, type TeacherView } from "@/components/view-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

const label = (c: { name: string; term: string }) => `${c.name} ${c.term}`;

function TeacherDashboard({ v }: { v: TeacherView }) {
  const quizzes = v.absence.some((row) => row.absent + row.sat > 0) || v.sq.length + v.cq.length > 0;
  return (
    <div className="page-open space-y-6">
      <PageHeader title="Dashboard" subtitle={`${v.cls.name} ${v.cls.term}. Absence and the continuous mark. Choose a student above to open that student's own dashboard.`} />
      <PrintMarks v={v} />
      <CorrectionExcuses v={v} />
      <Section title="HES detention" note="A deadline with no photo, a blank photo, the unmarked original, or a photo that does not correct the marked mistakes.">
        {v.hes.length === 0 ? <Empty>No student is on the HES list.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead><tr><th className="w-16">No.</th><th>Name</th><th>Papers</th></tr></thead>
              <tbody>
                {v.hes.map((row) => (
                  <tr key={row.studentId}>
                    <td className="text-muted-foreground">{row.classNumber}</td>
                    <td className="font-medium">{row.name}</td>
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
      <CorrectionPhotos photos={v.correctionPhotos} />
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
                  const countLabel = (n: number) => fmt(n);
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
    if (p.kind === "HW") return homeworkLetter(p.grade, p.absent);
    return p.score == null ? "—" : String(p.score);
  };
  return (
    <div className="page-open space-y-6">
      <PageHeader title={`Welcome back ${v.me.name}`} subtitle={`${v.me.class_label}, no. ${v.me.class_number}, ${label(v.cls)}`} actions={<StudentClassPicker v={v} />} />
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)]">
        <div className="border-l-4 border-primary bg-card px-5 py-6">
          <p className="text-sm text-muted-foreground">The mark that will appear on the report card</p>
          <p className="mt-2 font-serif text-6xl font-semibold leading-none text-primary">{fmt(v.websams.overall)}</p>
          <p className="mt-3 text-sm text-muted-foreground">Out of 200.</p>
          <dl className="mt-6 grid grid-cols-3 gap-4 border-t pt-4">
            {([
              ["A1", "Term test", v.websams.a1, true],
              ["A2", "Continuous work", v.websams.a2, false],
              ["A3", "Final exam", v.websams.a3, true],
            ] as const).map(([code, name, value, pendingWhenBlank]) => {
              const pending = pendingWhenBlank && value == null;
              return (
                <div key={code}>
                  <dt className="text-sm font-medium">{code}</dt>
                  <dd className="text-sm text-muted-foreground">{name}</dd>
                  <dd className={pending ? "mt-1 text-sm leading-5 text-muted-foreground" : "mt-1 font-serif text-2xl font-semibold"}>{pending ? "Not yet available" : fmt(value)}</dd>
                </div>
              );
            })}
          </dl>
        </div>
        <div className="rounded-lg border bg-card p-5">
          <h2 className="font-semibold">Overall ranking</h2>
          <p className="mt-3 font-serif text-5xl font-semibold leading-none text-primary">{v.card.rank == null ? "—" : placeWord(v.card.rank)}</p>
          <p className="mt-2 text-sm text-muted-foreground">{v.card.rank == null ? "Not available" : "From the report card mark, out of 200."}</p>
          {v.overallBoard.length > 0 && (
            <ol className="mt-4 max-h-72 overflow-y-auto border-t">
              {v.overallBoard.map((row, index) => (
                <li key={`${row.rank}-${row.name}-${index}`} className={cn("flex items-baseline gap-3 border-b py-2 text-sm last:border-b-0", row.isMe && "font-semibold text-primary")}>
                  <span className="w-8 tabular-nums text-muted-foreground">{row.rank}</span>
                  <span className="min-w-0 flex-1">{row.name}{row.isMe ? " (you)" : ""}</span>
                </li>
              ))}
            </ol>
          )}
          <dl className="mt-6 border-t">
            {([
              ["Top three, section quizzes", v.card.sq],
              ["Top three, chapter quizzes", v.card.cq],
              ["Homework A", v.card.hwA],
            ] as const).map(([l, x]) => (
              <div key={l} className="flex items-baseline justify-between gap-4 border-b py-3 last:border-b-0">
                <dt className="text-base">{l}</dt>
                <dd className="font-serif text-2xl font-semibold">{x}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <Section title="Across the term" note="Oldest first. Your percentage and the class average. Other students' scores stay hidden.">
        <div className="mb-4 space-y-1 text-base">
          <p>{recentImprovement(v.papers, "SQ")}</p>
          <p>{recentImprovement(v.papers, "CQ")}</p>
        </div>
        {shown.length === 0 ? <Empty>No papers match this choice.</Empty> : (
          <ScoreTimeline points={shown.map((p) => ({ id: p.id, label: chartLabel(p.title), mine: typeof p.pct === "number" ? p.pct : null, average: p.average }))} />
        )}
      </Section>
      <PaperFilter groups={DASHBOARD_PAPER_GROUPS} selected={selected} onSelected={setSelected} focus={focus} onFocus={setFocus} hint="The report card mark and your ranking stay for the whole term." />
      <Section title="Marks" note="Homework shows the letter entered for you. A blank homework is not yet entered. Other students' marks stay hidden.">
        {v.papers.length === 0 ? <Empty>No work yet.</Empty> : shown.length === 0 ? <Empty>No papers match this choice.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead><tr><th className="w-32">Date</th><th>Work</th><th className="w-28 text-right">Score</th><th className="w-36 text-right">Class average</th><th className="w-28 text-right">Total</th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td className="text-muted-foreground">{formatDate(p.givenOn)}</td>
                    <td><AssessmentName name={p.title} kind={p.kind} /></td>
                    <td className="text-right font-medium whitespace-nowrap">{mark(p)}</td>
                    <td className="text-right text-muted-foreground">{classAverageBeside(p.kind, p.total, p.average) ?? "—"}</td>
                    <td className="text-right text-muted-foreground">{p.total == null ? "—" : p.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <Corrections papers={v.corrections} />
    </div>
  );
}

function PrintMarks({ v }: { v: TeacherView }) {
  const [parts, setParts] = useState<Record<MarkPart, boolean>>({ A1: true, A2: true, A3: true });
  const chosen = (["A1", "A2", "A3"] as const).filter((part) => parts[part]);
  function download() {
    if (chosen.length === 0) return;
    const byId = new Map(v.websams.map((row) => [row.studentId, row]));
    const rows = [...v.students].sort((a, b) => a.class_number - b.class_number || a.name.localeCompare(b.name)).map((student) => {
      const mark = byId.get(student.id);
      return { classNumber: student.class_number, name: student.name, a1: mark?.a1 ?? null, a2: mark?.a2 ?? null, a3: mark?.a3 ?? null };
    });
    const bytes = marksWorkbook(rows, chosen);
    const url = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${`${v.cls.name} ${v.cls.term}`.replace(/[^\w.-]+/g, " ").trim()} marks.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-card px-4 py-3">
      <span className="text-sm font-medium">Print marks</span>
      {(["A1", "A2", "A3"] as const).map((part) => (
        <label key={part} className="flex items-center gap-2 text-sm">
          <Checkbox checked={parts[part]} onCheckedChange={(checked) => setParts((current) => ({ ...current, [part]: checked === true }))} aria-label={`Include ${part}`} />
          {part}
        </label>
      ))}
      <Button type="button" onClick={download} disabled={chosen.length === 0}>Print marks</Button>
    </div>
  );
}

async function fileToJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not read that photo.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not read that photo.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function CorrectionExcuses({ v }: { v: TeacherView }) {
  const qc = useQueryClient();
  const save = useServerFn(setCorrectionExcuses);
  const [paperId, setPaperId] = useState(v.correctionPapers[0]?.id ?? "");
  const [picked, setPicked] = useState<string[]>([]);
  const paper = v.correctionPapers.find((item) => item.id === paperId) ?? v.correctionPapers[0];
  const roster = [...v.students].sort((a, b) => a.class_number - b.class_number);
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
                  <span className="w-10 text-muted-foreground">{student.class_number}</span>
                  <span className="font-medium">{student.name}</span>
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

function Corrections({ papers }: { papers: StudentView["corrections"] }) {
  const { role, previewStudentId } = useAppState();
  const qc = useQueryClient();
  const send = useServerFn(uploadCorrection);
  const upload = useMutation({
    mutationFn: (input: { assessmentId: string; image: string; studentId?: string }) => send({ data: input }),
    onSuccess: (result) => {
      toast(result.message);
      void qc.invalidateQueries({ queryKey: ["view"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not upload"),
  });
  return (
    <Section title="Corrections" note="A paper has more than one page. Add a photo of each page of the corrected original paper before the deadline.">
      {papers.length === 0 ? <Empty>No correction deadline yet.</Empty> : (
        <ul className="space-y-4">
          {papers.map((paper) => (
            <li key={paper.assessmentId} className="flex flex-wrap items-end justify-between gap-3 border-b pb-4 last:border-b-0 last:pb-0">
              <div>
                <AssessmentName name={paper.title} kind={paper.kind} />
                <p className="mt-1 text-sm text-muted-foreground">Deadline {formatDate(paper.due)}</p>
                {paper.pages > 0 ? <p className="mt-1 text-sm text-muted-foreground">{paper.pages === 1 ? "1 page saved." : `${paper.pages} pages saved.`}</p> : null}
                <p className="mt-1 text-base">{paper.note}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {paper.previews.map((preview, index) => (
                    <img key={`${paper.assessmentId}:${index}`} src={`data:${preview.mime};base64,${preview.image}`} alt={`${paper.title}, page ${index + 1}`} className="max-h-64 max-w-full rounded-md border object-contain" />
                  ))}
                </div>
              </div>
              {paper.accepted ? null : <label className="block w-full max-w-sm text-base">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/*"
                  multiple
                  className="block h-12 w-full cursor-pointer rounded-md border-2 border-foreground bg-transparent px-3 text-base file:mr-3 file:h-11 file:border-0 file:bg-transparent file:px-3 file:align-middle file:text-base"
                  disabled={upload.isPending}
                  aria-label={`Add pages for ${paper.title}`}
                  onChange={(event) => {
                    const files = [...(event.target.files ?? [])];
                    event.target.value = "";
                    if (!files.length) return;
                    const studentId = role === "teacher" ? previewStudentId : null;
                    if (role === "teacher" && !studentId) return;
                    void (async () => {
                      for (const file of files) {
                        let image: string;
                        try {
                          image = await fileToJpeg(file);
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : "Could not read that photo.");
                          return;
                        }
                        await upload.mutateAsync(studentId ? { assessmentId: paper.assessmentId, image, studentId } : { assessmentId: paper.assessmentId, image });
                      }
                    })();
                  }}
                />
              </label>}
            </li>
          ))}
        </ul>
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

function CorrectionPhotos({ photos }: { photos: TeacherView["correctionPhotos"] }) {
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

function CorrectionStudent({ pages, markPending, approvalPending, deletionPending, onMark, onApprove, onDelete }: {
  pages: TeacherView["correctionPhotos"];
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
          {student.classNumber}. {student.name}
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
