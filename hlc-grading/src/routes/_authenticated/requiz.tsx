import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useView } from "@/lib/app-state";
import { sendRequizRequests, setRequizDone } from "@/lib/grading.functions";
import { requizAddress } from "@/lib/scoring";
import { AssessmentName, Empty, Mark, PageHeader, Section, tableCls } from "@/components/portal";
import { NonDataState, StudentClassPicker, type TeacherView } from "@/components/view-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/requiz")({
  head: () => ({ meta: [{ title: "Re-quiz tracker · HLC Grading Portal" }, { name: "description", content: "Students under 50% or absent on section and chapter quizzes." }] }),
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
      <div className="space-y-6">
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
    mutationFn: () => sendFn({ data: { pairs: chosen.map((row) => ({ assessmentId: row.assessmentId, studentId: row.studentId })) } }),
    onSuccess: (result) => setBlocked(result.blocked),
    onError: (error) => setBlocked(error instanceof Error ? error.message : "Could not send"),
  });
  const quizzes = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of v.requiz) if (!seen.has(row.assessmentId)) seen.set(row.assessmentId, row.title);
    return [...seen.entries()];
  }, [v.requiz]);
  const rows = v.requiz.filter((r) => (showDone || !r.done) && (quizId === "all" || r.assessmentId === quizId));
  const chosen = v.requiz.filter((r) => picked.includes(rowKey(r)));
  const pending = v.requiz.filter((r) => !r.done).length;
  const visibleKeys = rows.map(rowKey);
  const allVisible = visibleKeys.length > 0 && visibleKeys.every((key) => picked.includes(key));
  const toggle = (key: string, on: boolean) => setPicked((current) => on ? [...new Set([...current, key])] : current.filter((item) => item !== key));
  return (
    <div className="space-y-6">
      <PageHeader title={`Re-quiz tracker · ${v.cls.name} ${v.cls.term}`} subtitle={`${pending} pending. Email only the rows you select.`}
        actions={<div className="flex items-center gap-2"><Switch id="done" checked={showDone} onCheckedChange={setShowDone} /><Label htmlFor="done">Show completed</Label></div>} />
      <Section title="Under 50% or absent" note="Choose a quiz, tick the students, then confirm. The rest of the class is not emailed.">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="requiz-quiz" className="text-xs">Quiz</Label>
            <Select value={quizId} onValueChange={setQuizId}>
              <SelectTrigger id="requiz-quiz" className="h-9 w-64" aria-label="Quiz"><SelectValue /></SelectTrigger>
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
            <p className="mt-1 text-sm text-muted-foreground">After you press Send, each selected student is emailed from chyeung@hlc.edu.hk at their student number @hlc.edu.hk. The note asks them to come find you and names the quiz. Nobody else is included.</p>
            <ul className="mt-3 space-y-2 text-sm">
              {chosen.map((row) => (
                <li key={rowKey(row)}>
                  <span className="font-medium">{row.name}</span>
                  <span className="text-muted-foreground"> · {requizAddress(row.studentNumber) ?? "no school address"} · {row.title}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" disabled={send.isPending || chosen.length === 0} onClick={() => send.mutate()}>Send</Button>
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
