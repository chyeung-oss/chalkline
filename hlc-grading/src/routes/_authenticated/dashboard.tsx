import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Award } from "lucide-react";
import { toast } from "sonner";
import { useAppState, useView } from "@/lib/app-state";
import { openCorrectionPhoto, uploadCorrection } from "@/lib/grading.functions";
import { PaperFilter } from "@/components/paper-filter";
import { AssessmentName, Empty, PageHeader, Section, fmt, tableCls } from "@/components/portal";
import { ScoreTimeline } from "@/components/score-timeline";
import { DASHBOARD_PAPER_GROUPS, paperGroup, visiblePapers, type MarkFocus } from "@/lib/paper-filter";
import { classAverageBeside, homeworkLetter } from "@/lib/scoring";
import { NonDataState, StudentClassPicker, type StudentView, type TeacherView } from "@/components/view-states";
import { Button } from "@/components/ui/button";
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
      <Section title="HES detention (留堂)" note="A deadline with no photo, a blank photo, the unmarked original, or a photo that does not correct the marked mistakes.">
        {v.hes.length === 0 ? <Empty>No student is on the HES list.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead><tr><th className="w-16">No.</th><th>Name</th><th>Paper</th><th>Deadline</th><th>Outcome</th></tr></thead>
              <tbody>
                {v.hes.map((row) => (
                  <tr key={`${row.assessmentId}:${row.studentId}`}>
                    <td className="text-muted-foreground">{row.classNumber}</td>
                    <td className="font-medium">{row.name}</td>
                    <td>{row.title}</td>
                    <td className="text-muted-foreground">{formatDate(row.due)}</td>
                    <td>{row.line}</td>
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
      <PaperFilter groups={DASHBOARD_PAPER_GROUPS} selected={selected} onSelected={setSelected} focus={focus} onFocus={setFocus} hint="The report card mark and the performance counts stay for the whole term." />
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
      <Section title="Across the term" note="Oldest first. Your percentage and the class average. Other students' scores stay hidden.">
        {shown.length === 0 ? <Empty>No papers match this choice.</Empty> : (
          <ScoreTimeline points={shown.map((p) => ({ id: p.id, label: p.givenOn ? `${formatDate(p.givenOn).replace(/ \d{4}$/, "")} ${p.title}` : p.title, mine: typeof p.pct === "number" ? p.pct : null, average: p.average }))} />
        )}
      </Section>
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
                {paper.note ? <p className="mt-1 text-sm">{paper.note}</p> : null}
              </div>
              <label className="text-sm">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/*"
                  multiple
                  className="block text-sm"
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
              </label>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function CorrectionPhotos({ photos }: { photos: TeacherView["correctionPhotos"] }) {
  const send = useServerFn(openCorrectionPhoto);
  const open = useMutation({
    mutationFn: (input: { assessmentId: string; studentId: string; page: number }) => send({ data: input }),
    onSuccess: (photo) => {
      const binary = atob(photo.image);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: photo.mime }));
      window.open(url, "_blank", "noopener");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not open the photo"),
  });
  return (
    <Section title="Correction photos" note="Every page is kept. Open each one here. Students do not see this list.">
      {photos.length === 0 ? <Empty>No correction photos yet.</Empty> : (
        <div className="overflow-x-auto">
          <table className={tableCls}>
            <thead><tr><th className="w-16">No.</th><th>Name</th><th>Paper</th><th className="w-24">Page</th><th className="w-40">Uploaded</th><th className="w-28"></th></tr></thead>
            <tbody>
              {photos.map((photo) => (
                <tr key={`${photo.assessmentId}:${photo.studentId}:${photo.page}`}>
                  <td className="text-muted-foreground">{photo.classNumber}</td>
                  <td className="font-medium">{photo.name}</td>
                  <td>{photo.title}</td>
                  <td className="text-muted-foreground">Page {photo.page}</td>
                  <td className="text-muted-foreground">{new Date(photo.uploadedAt).toLocaleString("en-GB", { timeZone: "Asia/Hong_Kong", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="text-right">
                    <Button type="button" variant="outline" size="sm" disabled={open.isPending} onClick={() => open.mutate({ assessmentId: photo.assessmentId, studentId: photo.studentId, page: photo.page })}>Open</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
