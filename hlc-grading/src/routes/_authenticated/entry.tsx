import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Save } from "lucide-react";
import { latestGoogleAccessToken, supabase } from "@/integrations/supabase/client";
import { addAssessment, deleteAssessment, getEntrySheet, listWaitingGradeNotices, saveScores, sendWaitingGradeNotices } from "@/lib/grading.functions";
import { clearGradeNoticeSend, googleRedirectError, readGradeNoticeSend, safeMailError, saveGradeNoticeSend, teacherGradeMailConsent } from "@/lib/google-auth";
import { useAppState } from "@/lib/app-state";
import { displayMark, GRADES, KINDS, KIND_LABEL, isGrade, isTestKind, scoreSheetWarning, type Kind } from "@/lib/scoring";
import { AssessmentName, Empty, PageHeader, tableCls } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/entry")({
  beforeLoad: ({ context }) => {
    if (context.role !== "teacher") throw redirect({ to: "/dashboard" });
  },
  head: () => ({ meta: [{ title: "Data Entry, HLC Grading Portal" }, { name: "description", content: "Enter homework grades and quiz or exam scores for a class." }] }),
  component: EntryPage,
});

type Parsed = { ok: true; grade: (typeof GRADES)[number] | null; score: number | null; absent: boolean } | { ok: false };
function parse(kind: Kind, raw: string): Parsed {
  const v = raw.trim().toUpperCase();
  if (!v) return { ok: true, grade: null, score: null, absent: false };
  if (kind === "HW") return isGrade(v) ? { ok: true, grade: v, score: null, absent: false } : { ok: false };
  if (v === "ABS") return { ok: true, grade: null, score: null, absent: true };
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? { ok: true, grade: null, score: n, absent: false } : { ok: false };
}

function EntryPage() {
  const { classId } = useAppState();
  const qc = useQueryClient();
  const sheetFn = useServerFn(getEntrySheet);
  const saveFn = useServerFn(saveScores);
  const addFn = useServerFn(addAssessment);
  const deleteFn = useServerFn(deleteAssessment);
  const waitingFn = useServerFn(listWaitingGradeNotices);
  const sendFn = useServerFn(sendWaitingGradeNotices);
  const sheet = useQuery({ queryKey: ["sheet", classId], queryFn: () => sheetFn({ data: { classId: classId! } }), enabled: !!classId });
  const waiting = useQuery({ queryKey: ["grade-notices", classId], queryFn: () => waitingFn({ data: { classId: classId! } }), enabled: !!classId });
  const [mailNote, setMailNote] = useState("");
  const [sendingMail, setSendingMail] = useState(false);
  const [assessmentId, setAssessmentId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [total, setTotal] = useState("");
  const [dirty, setDirty] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");
  const [dueDraft, setDueDraft] = useState("");
  const [newName, setNewName] = useState("");
  const [newDate, setNewDate] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Hong_Kong" }));
  const [newKind, setNewKind] = useState<Kind>("CQ");
  const [deleteName, setDeleteName] = useState("");
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const assessments = sheet.data?.assessments ?? [];
  const allowPaper2 = sheet.data?.paper2 ?? false;
  const kinds = KINDS.filter((k) => allowPaper2 || k !== "FINAL2");
  const students = sheet.data?.students ?? [];
  const current = assessments.find((a) => a.id === assessmentId) ?? null;

  useEffect(() => { setAssessmentId(null); }, [classId]);
  useEffect(() => { if (!allowPaper2 && newKind === "FINAL2") setNewKind("CQ"); }, [allowPaper2, newKind]);
  useEffect(() => {
    if (!assessmentId && assessments[0]) setAssessmentId(assessments[0].id);
  }, [assessments, assessmentId]);
  useEffect(() => {
    if (!current || !sheet.data) return;
    const d: Record<string, string> = {};
    for (const s of sheet.data.scores) {
      if (s.assessment_id !== current.id) continue;
      d[s.student_id] = current.kind === "HW" ? (s.grade ?? "") : s.absent ? "ABS" : s.score == null ? "" : String(s.score);
    }
    setDraft(d);
    setTotal(current.total == null ? "" : String(current.total));
    setNameDraft(current.title);
    setDateDraft(current.givenOn ?? "");
    setDueDraft(current.correctionDue ?? "");
    setDeleteName("");
    setDirty(false);
  }, [current?.id, sheet.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsTotal = !!current && current.kind !== "HW";
  const asksForCorrection = !!current && isTestKind(current.kind);
  const parsed = useMemo(() => Object.fromEntries(students.map((s) => [s.id, parse(current?.kind ?? "HW", draft[s.id] ?? "")])), [students, draft, current]);
  const invalid = Object.values(parsed).filter((p) => !p.ok).length;
  const totalNum = Number(total);
  const totalBad = needsTotal && (!total.trim() || !Number.isFinite(totalNum) || totalNum <= 0);
  const sheetWarning = scoreSheetWarning(current?.kind ?? "HW", needsTotal && !totalBad ? totalNum : null, students.flatMap((s) => {
    const p = parsed[s.id];
    return p?.ok ? [{ score: p.score, absent: p.absent }] : [];
  }));

  const nameMissing = !nameDraft.trim();
  const save = useMutation({
    mutationFn: () => saveFn({ data: {
      assessmentId: current!.id,
      title: nameDraft.trim(),
      givenOn: dateDraft || null,
      correctionDue: asksForCorrection ? (dueDraft || null) : null,
      total: needsTotal ? totalNum : null,
      entries: students.map((s) => { const p = parsed[s.id]; return p?.ok ? { student_id: s.id, grade: p.grade, score: p.score, absent: p.absent } : null; }).filter((x): x is NonNullable<typeof x> => !!x),
    } }),
    onSuccess: (result) => {
      toast.success(`Saved ${nameDraft.trim()}`);
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["sheet", classId] });
      qc.invalidateQueries({ queryKey: ["view"] });
      qc.invalidateQueries({ queryKey: ["grade-notices", classId] });
      if (result.mail.waiting) void sendWaitingMail(result.mail.blocked);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  const add = useMutation({
    mutationFn: () => addFn({ data: { classId: classId!, kind: newKind, title: newName.trim(), givenOn: newDate } }),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ["sheet", classId] });
      await qc.invalidateQueries({ queryKey: ["grade-notices", classId] });
      setAssessmentId(r.id);
      setNewName("");
      toast.success("Assessment added");
      if (r.mail.waiting) void sendWaitingMail(r.mail.blocked);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not add assessment"),
  });
  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { assessmentId: current!.id } }),
    onSuccess: async (result) => {
      setAssessmentId(null);
      setDeleteName("");
      setDirty(false);
      await qc.invalidateQueries({ queryKey: ["sheet", classId] });
      await qc.invalidateQueries({ queryKey: ["view"] });
      toast.success(`Deleted ${result.title}`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not delete the paper"),
  });

  async function askForMailPermission() {
    if (!classId) return;
    saveGradeNoticeSend(classId);
    setMailNote("Google is asking chyeung@hlc.edu.hk to allow sending mail.");
    const { error } = await supabase.auth.signInWithOAuth(teacherGradeMailConsent(window.location.origin));
    if (error) {
      clearGradeNoticeSend();
      setMailNote(safeMailError(error));
    }
  }

  async function sendWaitingMail(fallback?: string | null) {
    if (!classId || sendingMail) return;
    setSendingMail(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.provider_token || latestGoogleAccessToken();
      if (!token) {
        setMailNote(fallback || "Email is waiting. The paper is saved.");
        return;
      }
      const result = await sendFn({ data: { classId, googleAccessToken: token } });
      await qc.invalidateQueries({ queryKey: ["grade-notices", classId] });
      if (result.ok) {
        setMailNote("");
        if (result.sent) toast.success(result.sent === 1 ? "Sent 1 class email." : `Sent ${result.sent} class emails.`);
        return;
      }
      if (result.needsConsent) {
        setMailNote(result.blocked);
        return;
      }
      setMailNote(result.sent ? `Sent ${result.sent}. ${result.blocked}` : result.blocked);
    } catch (error) {
      setMailNote(safeMailError(error) || "Email is waiting. The paper is saved.");
    } finally {
      setSendingMail(false);
    }
  }

  useEffect(() => {
    const denied = googleRedirectError(window.location.search, window.location.hash);
    const pending = readGradeNoticeSend();
    if (denied) {
      if (pending) clearGradeNoticeSend();
      setMailNote(denied);
      return;
    }
    if (!pending || pending !== classId) return;
    let cancel = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (cancel) return;
      const token = data.session?.provider_token || latestGoogleAccessToken();
      clearGradeNoticeSend();
      if (!token) {
        setMailNote("Google did not allow sending mail from chyeung@hlc.edu.hk.");
        return;
      }
      void sendWaitingMail();
    });
    return () => {
      cancel = true;
    };
  }, [classId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!classId) return <><PageHeader title="Data Entry" subtitle="Next step: create the class, then come back here to enter marks." /><Empty>No class yet. <Link to="/classes/new" className="font-medium text-primary underline">Add a class</Link> to start.</Empty></>;

  const move = (i: number, d: number) => { const el = refs.current[i + d]; if (el) { el.focus(); el.select(); } };

  return (
    <div className="page-open">
      <PageHeader title="Data Entry" subtitle="Pick an assessment by its name. The category only decides how the mark is scored. Use ↑ ↓ or Enter to move between students." />
      {(mailNote || (waiting.data?.waiting ?? 0) > 0) && (
        <div className="mb-4 rounded-md border bg-accent p-4">
          <p className="text-sm">{mailNote || "Email is waiting. The paper is saved."}</p>
          <p className="mt-1 text-sm text-muted-foreground">{waiting.data?.waiting ?? 0} class email{(waiting.data?.waiting ?? 0) === 1 ? "" : "s"} waiting. Daily performance and classwork are not emailed. The practice student is left out.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" disabled={sendingMail} onClick={() => void sendWaitingMail(mailNote)}>Send waiting emails</Button>
            <Button type="button" variant="outline" disabled={sendingMail} onClick={() => void askForMailPermission()}>Allow sending mail</Button>
          </div>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <div className="rounded-lg border bg-card p-3">
            <div className="mb-2 px-1 text-sm font-medium text-muted-foreground">Assessments</div>
            <ul className="max-h-[28rem] space-y-0.5 overflow-y-auto">
              {assessments.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => { if (dirty && !confirm("Discard unsaved changes?")) return; setAssessmentId(a.id); }}
                    className={cn("flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-base hover:bg-muted", a.id === assessmentId && "bg-accent font-medium text-accent-foreground")}>
                    <AssessmentName name={a.title} kind={a.kind} />
                    <span className="shrink-0 text-xs text-muted-foreground">{a.kind === "HW" ? "grade" : a.total ? `/${a.total}` : "set total"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <div className="mb-2 text-sm font-medium text-muted-foreground">Add an assessment</div>
            <div className="space-y-2">
              <Label htmlFor="new-name" className="text-sm">Name</Label>
              <Input id="new-name" value={newName} placeholder="Chapter 1 CQ" onChange={(e) => setNewName(e.target.value)} />
              <Label htmlFor="new-date" className="text-sm">Date</Label>
              <Input id="new-date" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
              <Label htmlFor="new-kind" className="text-sm">Category</Label>
              <Select value={newKind} onValueChange={(v) => setNewKind(v as Kind)}>
                <SelectTrigger id="new-kind" className="w-full" aria-label="Category"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {kinds.map((k) => <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" className="w-full" onClick={() => add.mutate()} disabled={add.isPending || !newName.trim() || !newDate}><Plus className="size-4" />Add</Button>
            </div>
          </div>
        </aside>
        <div className="rounded-lg border bg-card">
          {!current ? <div className="p-6"><Empty>Loading the mark sheet…</Empty></div> : (
            <>
              <div className="flex flex-wrap items-end gap-4 border-b p-4">
                <div className="w-full max-w-xl shrink-0 space-y-1.5">
                  <Label htmlFor="assessment-name" className="text-base font-semibold text-foreground">Assessment Type and Name</Label>
                  <p className="text-sm text-muted-foreground">{KIND_LABEL[current.kind]}</p>
                  <Input id="assessment-name" value={nameDraft} onChange={(e) => { setNameDraft(e.target.value); setDirty(true); }} className={cn("h-12 w-full max-w-xl border-[3px] border-primary bg-background px-3 text-lg font-semibold text-foreground shadow-sm md:h-12 md:text-lg", nameMissing && "border-destructive")} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="assessment-date" className="text-sm">Date</Label>
                  <Input id="assessment-date" type="date" value={dateDraft} onChange={(e) => { setDateDraft(e.target.value); setDirty(true); }} className="w-44" />
                </div>
                {asksForCorrection && (
                  <div className="space-y-1">
                    <Label htmlFor="correction-due" className="text-sm">Correction deadline</Label>
                    <Input id="correction-due" type="date" value={dueDraft} onChange={(e) => { setDueDraft(e.target.value); setDirty(true); }} className="w-44" />
                  </div>
                )}
                {needsTotal && (
                  <div className="space-y-1">
                    <Label htmlFor="total" className="text-sm">Total marks</Label>
                    <Input id="total" inputMode="decimal" value={total} onChange={(e) => { setTotal(e.target.value); setDirty(true); }} className={cn("w-28 text-right", totalBad && "border-destructive")} />
                  </div>
                )}
                <div className="ml-auto flex flex-wrap items-end gap-3">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    {current.kind === "HW" ? <span>Grades: {GRADES.join(" ")}</span> : <span>Number, or ABS if absent. A blank is not entered.</span>}
                    <Button onClick={() => save.mutate()} disabled={save.isPending || invalid > 0 || totalBad || !!sheetWarning || nameMissing || !dirty}><Save className="size-4" />Save</Button>
                  </div>
                </div>
              </div>
              {(invalid > 0 || !!sheetWarning || totalBad) && (
                <div className="border-b bg-warning-soft px-4 py-2 text-sm">
                  {nameMissing && <span className="mr-4">Type a name for this assessment.</span>}
                  {totalBad && <span className="mr-4">Enter the total marks before saving.</span>}
                  {invalid > 0 && <span className="mr-4">{invalid} entr{invalid === 1 ? "y is" : "ies are"} not valid.</span>}
                  {sheetWarning && <span>{sheetWarning}</span>}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className={tableCls}>
                  <thead><tr><th className="w-24">No.</th><th className="w-32">Student no.</th><th>Name</th><th className="w-40">{current.kind === "HW" ? "Grade" : "Score"}</th><th className="w-24 text-right">%</th></tr></thead>
                  <tbody>
                    {students.map((s, i) => {
                      const p = parsed[s.id];
                      const pct = p?.ok && p.score != null && !totalBad ? (p.score / totalNum) * 100 : null;
                      const tooHigh = !!p?.ok && p.score != null && !totalBad && p.score > totalNum;
                      return (
                        <tr id={`student-${s.id}`} key={s.id} className="group scroll-mt-28 focus-within:bg-accent focus-within:shadow-[inset_4px_0_0_var(--primary)]">
                          <td className="text-muted-foreground group-focus-within:font-semibold group-focus-within:text-primary">{s.class_label} {s.class_number}</td>
                          <td className="text-muted-foreground">{s.student_number}</td>
                          <td className="font-medium group-focus-within:font-semibold group-focus-within:text-primary">{s.name}</td>
                          <td>
                            <Input ref={(el) => { refs.current[i] = el; }} aria-label={`${nameDraft || current.title} for ${s.name}`}
                              value={draft[s.id] ?? ""} list={current.kind === "HW" ? "grades" : undefined}
                              onChange={(e) => { setDraft({ ...draft, [s.id]: e.target.value }); setDirty(true); }}
                              onBlur={(e) => { const v = e.target.value.trim().toUpperCase(); if (v !== (draft[s.id] ?? "")) setDraft((d) => ({ ...d, [s.id]: v })); }}
                              onKeyDown={(e) => {
                                if (e.key === "ArrowDown" || e.key === "Enter") { e.preventDefault(); move(i, 1); }
                                if (e.key === "ArrowUp") { e.preventDefault(); move(i, -1); }
                              }}
                              className={cn("w-32 uppercase", ((p && !p.ok) || tooHigh) && "border-destructive bg-destructive/5")} />
                          </td>
                          <td className={cn("text-right", pct != null && pct < 50 && "text-destructive")}>{pct == null ? (p?.ok && p.absent ? "ABS" : "") : displayMark(pct)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <datalist id="grades">{GRADES.map((g) => <option key={g} value={g} />)}</datalist>
              <details className="border-t px-4 py-3 text-sm text-muted-foreground">
                <summary className="cursor-pointer select-none">Delete this paper</summary>
                <div className="mt-3 max-w-md space-y-2">
                  <p>This removes {current.title} and its scores. Students stay on the class. Type the paper name to confirm.</p>
                  <Label htmlFor="delete-name" className="text-sm">Paper name</Label>
                  <Input id="delete-name" value={deleteName} autoComplete="off" onChange={(e) => setDeleteName(e.target.value)} placeholder={current.title} />
                  <Button type="button" variant="destructive" size="sm" disabled={remove.isPending || deleteName.trim() !== current.title} onClick={() => remove.mutate()}>Delete paper</Button>
                </div>
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
