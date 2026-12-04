import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { latestGoogleAccessToken, supabase } from "@/integrations/supabase/client";
import { useView } from "@/lib/app-state";
import { sendRequizRequests, setRequizDone } from "@/lib/grading.functions";
import { clearConfirmedPairs, googleRedirectError, readConfirmedPairs, safeMailError, saveConfirmedPairs, teacherMailConsent, type MailPair } from "@/lib/google-auth";
import { requizAddress, requizMessage } from "@/lib/scoring";
import { AssessmentName, Empty, Mark, PageHeader, Section, tableCls } from "@/components/portal";
import { NonDataState, StudentClassPicker, type TeacherView } from "@/components/view-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/requiz")({
  head: () => ({ meta: [{ title: "Re-quiz tracker, HLC Grading Portal" }, { name: "description", content: "Students under 50% or absent on section and chapter quizzes." }] }),
  component: RequizPage,
});

function RequizPage() {
  const q = useView();
  if (q.isPending) return <><PageHeader title="Re-quiz tracker" /><Empty>Loading…</Empty></>;
  if (q.isError) return <><PageHeader title="Re-quiz tracker" /><Empty>Could not load. Please refresh.</Empty></>;
  const v = q.data;
  if (v.role === "teacher") return <TeacherRequiz v={v} />;
  if (v.role === "student") {
    return (
      <div className="page-open space-y-6">
        <PageHeader title="My re-quizzes" subtitle="Quizzes under 50% or missed that still need a re-quiz." actions={<StudentClassPicker v={v} />} />
        <Section title="Pending">
          {v.requiz.length === 0 ? <Empty>Nothing pending.</Empty> : (
            <div className="overflow-x-auto">
              <table className={tableCls}>
                <thead><tr><th>Quiz</th><th className="text-right">Result</th></tr></thead>
                <tbody>{v.requiz.map((r, i) => <tr key={i}><td><AssessmentName name={r.title} kind={r.kind} /></td><td className="text-right"><Mark v={r.pct} /></td></tr>)}</tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    );
  }
  return <><PageHeader title="Re-quiz tracker" /><NonDataState v={v} /></>;
}

const rowKey = (r: { assessmentId: string; studentId: string }) => `${r.assessmentId}:${r.studentId}`;

function TeacherRequiz({ v }: { v: TeacherView }) {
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
    <div className="page-open space-y-6">
      <PageHeader title="Re-quiz tracker" subtitle={`${v.cls.name} ${v.cls.term}. ${pending} pending. Email only the rows you select.`}
        actions={<div className="flex items-center gap-2"><Switch id="done" checked={showDone} onCheckedChange={setShowDone} /><Label htmlFor="done">Show completed</Label></div>} />
      <Section title="Under 50% or absent" note="Choose a quiz, tick the students, then confirm. The rest of the class is not emailed.">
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
    </div>
  );

  function toggleVisible(on: boolean) {
    setPicked((current) => on ? [...new Set([...current, ...visibleKeys])] : current.filter((key) => !visibleKeys.includes(key)));
  }
}
