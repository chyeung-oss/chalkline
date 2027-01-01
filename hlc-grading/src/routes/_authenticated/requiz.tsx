import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { latestGoogleAccessToken, supabase } from "@/integrations/supabase/client";
import { useAppState, useView } from "@/lib/app-state";
import { sendRequizRequests, setRequizDone, uploadCorrection } from "@/lib/grading.functions";
import { clearConfirmedPairs, googleRedirectError, readConfirmedPairs, safeMailError, saveConfirmedPairs, teacherMailConsent, type MailPair } from "@/lib/google-auth";
import { requizAddress, requizMessage } from "@/lib/scoring";
import { AssessmentName, Empty, Mark, PageHeader, Section, tableCls } from "@/components/portal";
import { CorrectionEmptyArt, QuizzesArt, RequizEmptyArt } from "@/components/page-art";
import { GuideNote } from "@/components/guide-note";
import { HowToUse } from "@/components/how-to-use";
import { GuideProvider, useGuide } from "@/lib/guide-state";
import { NonDataState, StudentPageHeading, StudentWelcome, type StudentView, type TeacherView } from "@/components/view-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/requiz")({
  head: () => ({ meta: [{ title: "Quizzes, HLC Grading Portal" }, { name: "description", content: "Upload a correction, or see which quizzes still need a re-quiz." }] }),
  component: RequizPage,
});

function RequizPage() {
  const q = useView();
  if (q.isPending) return <><PageHeader title="Quizzes" /><Empty>Loading…</Empty></>;
  if (q.isError) return <><PageHeader title="Quizzes" /><Empty>Could not load. Please refresh.</Empty></>;
  const v = q.data;
  if (v.role === "teacher") return <TeacherRequiz v={v} />;
  if (v.role === "student") return <StudentQuizzes v={v} />;
  return <><PageHeader title="Quizzes" /><NonDataState v={v} /></>;
}

function QuizTabs({ tab, onChange }: { tab: "upload" | "progress"; onChange: (tab: "upload" | "progress") => void }) {
  const tabs = [
    ["upload", "Upload corrections"],
    ["progress", "Re-quiz progress"],
  ] as const;
  return (
    <div role="tablist" aria-label="Quizzes" data-guide="quiz-tabs" className="flex flex-wrap gap-2">
      {tabs.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onChange(id)} className={tab === id ? "inline-flex min-h-11 items-center rounded-md border border-primary bg-primary px-4 text-base text-primary-foreground" : "inline-flex min-h-11 items-center rounded-md border bg-secondary px-4 text-base"}>
          {label}
        </button>
      ))}
    </div>
  );
}

function StudentQuizzes({ v }: { v: StudentView }) {
  return (
    <GuideProvider page="quizzes">
      <StudentQuizzesBody v={v} />
    </GuideProvider>
  );
}

function StudentQuizzesBody({ v }: { v: StudentView }) {
  const [tab, setTab] = useState<"upload" | "progress">("upload");
  const guide = useGuide();
  const showUpload = tab === "upload" || !!guide?.open;
  const showProgress = tab === "progress" || !!guide?.open;
  return (
    <div className="page-open student-play space-y-6">
      <StudentWelcome v={v} />
      <div className="flex justify-end">
        <HowToUse page="quizzes" />
      </div>
      <StudentPageHeading title="Quizzes" subtitle="Upload a correction, or see which quizzes still need a re-quiz." art={<QuizzesArt className="mb-6" />} />
      <div>
        <QuizTabs tab={tab} onChange={setTab} />
        <GuideNote target="quiz-tabs" />
      </div>
      {showUpload ? <div data-guide="upload-corrections"><UploadCorrections papers={v.corrections} /><GuideNote target="upload-corrections" /></div> : null}
      {showProgress ? (
        <div data-guide="requiz-progress">
        <Section title="Re-quiz progress" note="Every re-quiz. A tick means it is finished.">
          {v.requiz.length === 0 ? <Empty art={<RequizEmptyArt />}>No re-quiz.</Empty> : (
            <div className="overflow-x-auto">
              <table className={tableCls}>
                <thead><tr><th className="w-12">Done</th><th>Quiz</th><th className="text-right">Result</th></tr></thead>
                <tbody>{v.requiz.map((r, i) => (
                  <tr key={`${r.title}-${i}`}>
                    <td><Checkbox aria-label={r.done ? `${r.title} finished` : `${r.title} not done`} checked={r.done} disabled className="disabled:cursor-default disabled:opacity-100" /></td>
                    <td><AssessmentName name={r.title} kind={r.kind} /></td>
                    <td className="text-right"><Mark v={r.pct} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Section>
        <GuideNote target="requiz-progress" />
        </div>
      ) : null}
    </div>
  );
}

function formatDate(iso: string | null) {
  if (!iso) return "—";
  const [year, month, day] = iso.split("-");
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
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

function UploadCorrections({ papers }: { papers: StudentView["corrections"] }) {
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
    <Section title="Upload corrections" note="Add a photo of each corrected page before the deadline. Homework does not need a photo.">
      {papers.length === 0 ? <Empty art={<CorrectionEmptyArt />}>No correction to upload.</Empty> : (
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

const rowKey = (r: { assessmentId: string; studentId: string }) => `${r.assessmentId}:${r.studentId}`;

function TeacherRequiz({ v }: { v: TeacherView }) {
  const [tab, setTab] = useState<"upload" | "progress">("progress");
  const [showDone, setShowDone] = useState(false);
  const [quizId, setQuizId] = useState("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [opening, setOpening] = useState(false);
  const [blocked, setBlocked] = useState("");
  const qc = useQueryClient();
  const fn = useServerFn(setRequizDone);
  const sendFn = useServerFn(sendRequizRequests);
  const m = useMutation({
    mutationFn: (x: { assessmentId: string; studentId: string; done: boolean }) => fn({ data: x }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["view"] }),
    onError: () => toast.error("Could not update"),
  });
  const send = useMutation({
    mutationFn: (input: { pairs: MailPair[]; token: string }) => sendFn({ data: { pairs: input.pairs, googleAccessToken: input.token } }),
    onSuccess: (result) => {
      if (result.ok) {
        toast.success(result.sent === 1 ? "Sent 1 re-quiz email." : `Sent ${result.sent} re-quiz emails.`);
        setBlocked("");
        setConfirming(false);
        setPicked([]);
        return;
      }
      setBlocked(result.sent ? `Sent ${result.sent}. ${result.blocked}` : result.blocked);
    },
    onError: (error) => setBlocked(safeMailError(error)),
  });
  const sendRef = useRef(send.mutate);
  sendRef.current = send.mutate;

  useEffect(() => {
    const denied = googleRedirectError(window.location.search, window.location.hash);
    const pending = readConfirmedPairs();
    if (denied) {
      if (pending) clearConfirmedPairs();
      setBlocked(denied);
      return;
    }
    if (!pending) return;
    let cancel = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (cancel) return;
      const token = data.session?.provider_token || latestGoogleAccessToken();
      if (!token) {
        clearConfirmedPairs();
        setBlocked("Google did not allow sending mail from chyeung@hlc.edu.hk.");
        return;
      }
      clearConfirmedPairs();
      setConfirming(true);
      sendRef.current({ pairs: pending, token });
    });
    return () => {
      cancel = true;
    };
  }, []);

  async function askForMailPermission(pairs: MailPair[]) {
    saveConfirmedPairs(pairs);
    setBlocked("Google is asking chyeung@hlc.edu.hk to allow sending mail.");
    const { error } = await supabase.auth.signInWithOAuth(teacherMailConsent(window.location.origin));
    if (error) {
      clearConfirmedPairs();
      setBlocked(safeMailError(error));
    }
  }

  async function confirmSend(pairs: MailPair[]) {
    if (opening) return;
    setOpening(true);
    setBlocked("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.provider_token || latestGoogleAccessToken();
      if (!token) {
        await askForMailPermission(pairs);
        return;
      }
      const result = await sendFn({ data: { pairs, googleAccessToken: token } });
      if (!result.ok && result.needsConsent) {
        await askForMailPermission(pairs);
        return;
      }
      if (result.ok) {
        toast.success(result.sent === 1 ? "Sent 1 re-quiz email." : `Sent ${result.sent} re-quiz emails.`);
        setBlocked("");
        setConfirming(false);
        setPicked([]);
        return;
      }
      setBlocked(result.sent ? `Sent ${result.sent}. ${result.blocked}` : result.blocked);
    } catch (error) {
      setBlocked(safeMailError(error));
    } finally {
      setOpening(false);
    }
  }
  const quizzes = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of v.requiz) if (!seen.has(row.assessmentId)) seen.set(row.assessmentId, row.title);
    return [...seen.entries()];
  }, [v.requiz]);
  const rows = v.requiz.filter((r) => (showDone || !r.done) && (quizId === "all" || r.assessmentId === quizId));
  const chosen = v.requiz.filter((r) => picked.includes(rowKey(r)));
  const letters = [...chosen.reduce((groups, row) => {
    const group = groups.get(row.studentId) ?? { id: row.studentId, name: row.name, address: requizAddress(row.studentNumber), titles: [] as string[] };
    group.titles.push(row.title);
    groups.set(row.studentId, group);
    return groups;
  }, new Map<string, { id: string; name: string; address: string | null; titles: string[] }>()).values()];
  const pending = v.requiz.filter((r) => !r.done).length;
  const visibleKeys = rows.map(rowKey);
  const allVisible = visibleKeys.length > 0 && visibleKeys.every((key) => picked.includes(key));
  const toggle = (key: string, on: boolean) => setPicked((current) => on ? [...new Set([...current, key])] : current.filter((item) => item !== key));
  return (
    <div className="page-open student-play space-y-6">
      <PageHeader title="Quizzes" subtitle={`${v.cls.name} ${v.cls.term}. ${pending} pending. Email only the rows you select.`}
        actions={tab === "progress" ? <div className="flex items-center gap-2"><Switch id="done" checked={showDone} onCheckedChange={setShowDone} /><Label htmlFor="done">Show completed</Label></div> : undefined} />
      <QuizTabs tab={tab} onChange={setTab} />
      {tab === "upload" ? <Section title="Upload corrections" note="Students upload their own corrections. Homework does not need a photo."><p className="text-sm text-muted-foreground">Photos arrive on the Dashboard after a student uploads them.</p></Section> : (
      <Section title="Re-quiz progress" note="Choose a quiz, tick the students, then confirm. The rest of the class is not emailed.">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="requiz-quiz" className="text-sm">Quiz</Label>
            <Select value={quizId} onValueChange={setQuizId}>
              <SelectTrigger id="requiz-quiz" className="w-64" aria-label="Quiz"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All quizzes</SelectItem>
                {quizzes.map(([id, title]) => <SelectItem key={id} value={id}>{title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" disabled={chosen.length === 0} onClick={() => { setBlocked(""); setConfirming(true); }}>Request re-quiz{chosen.length ? ` (${chosen.length})` : ""}</Button>
        </div>
        {confirming && (
          <div className="mb-4 rounded-md border bg-accent p-4">
            <h3 className="font-semibold">Send only these requests?</h3>
            <p className="mt-1 text-sm text-muted-foreground">After you press Send, Google asks chyeung@hlc.edu.hk to allow sending mail. Each selected student gets one email from chyeung@hlc.edu.hk at their student number @hlc.edu.hk. Several papers are listed in that same email.</p>
            <ul className="mt-3 space-y-3 text-sm">
              {letters.map((letter) => {
                const note = requizMessage(letter.name, letter.titles);
                return (
                  <li key={letter.id}>
                    <div className="font-medium">{letter.name}</div>
                    <div className="text-muted-foreground">{letter.address ?? "no school address"}</div>
                    <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{note.subject}{"\n"}{note.text}</p>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" disabled={opening || send.isPending || chosen.length === 0} onClick={() => void confirmSend(chosen.map((row) => ({ assessmentId: row.assessmentId, studentId: row.studentId })))}>Send</Button>
              <Button type="button" variant="outline" onClick={() => { setConfirming(false); setBlocked(""); }}>Cancel</Button>
            </div>
            {blocked && <p className="mt-3 text-sm text-destructive">{blocked}</p>}
          </div>
        )}
        {rows.length === 0 ? <Empty>No re-quizzes to track.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead>
                <tr>
                  <th className="w-12"><Checkbox aria-label="Select the rows in this list" checked={allVisible} onCheckedChange={(c) => toggleVisible(c === true)} /></th>
                  <th className="w-14">No.</th><th>Name</th><th>Quiz</th><th className="text-right">Result</th><th className="w-28 text-center">Done</th>
                </tr>
              </thead>
              <tbody>{rows.map((r) => (
                <tr key={rowKey(r)} className={r.done ? "text-muted-foreground" : ""}>
                  <td><Checkbox aria-label={`Request a re-quiz for ${r.name}, ${r.title}`} checked={picked.includes(rowKey(r))} onCheckedChange={(c) => toggle(rowKey(r), c === true)} /></td>
                  <td>{r.classNumber}</td><td className="font-medium">{r.name}</td><td><AssessmentName name={r.title} kind={r.kind} /></td>
                  <td className="text-right"><Mark v={r.pct} /></td>
                  <td className="text-center"><Checkbox aria-label={`Re-quiz done for ${r.name}, ${r.title}`} checked={r.done} disabled={m.isPending}
                    onCheckedChange={(c) => m.mutate({ assessmentId: r.assessmentId, studentId: r.studentId, done: c === true })} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Section>
      )}
    </div>
  );

  function toggleVisible(on: boolean) {
    setPicked((current) => on ? [...new Set([...current, ...visibleKeys])] : current.filter((key) => !visibleKeys.includes(key)));
  }
}
