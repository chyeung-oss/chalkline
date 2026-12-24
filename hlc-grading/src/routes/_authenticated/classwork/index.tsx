import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getClassworkAiStatus, getClassworkLive, listClasswork, markClassworkNow, saveClasswork, setClassworkMark } from "@/lib/classwork.functions";
import { CLASSWORK_QUESTION_COUNT, type ClassworkKind, type ClassworkMark } from "@/lib/classwork";
import { useAppState } from "@/lib/app-state";
import { Empty, PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/classwork/")({
  beforeLoad: ({ context }) => {
    if (context.role !== "teacher") throw redirect({ to: "/dashboard" });
  },
  head: () => ({ meta: [{ title: "Classwork, HLC Grading Portal" }, { name: "description", content: "Add classwork before a lesson and watch who has done it." }] }),
  component: ClassworkPage,
});

type DraftQuestion = { kind: ClassworkKind; prompt: string; answer: string; choices: string };

function emptyQuestions(): DraftQuestion[] {
  return Array.from({ length: CLASSWORK_QUESTION_COUNT }, () => ({ kind: "mc", prompt: "", answer: "", choices: "A\nB\nC\nD" }));
}

function ClassworkPage() {
  const { classId } = useAppState();
  const qc = useQueryClient();
  const listFn = useServerFn(listClasswork);
  const saveFn = useServerFn(saveClasswork);
  const liveFn = useServerFn(getClassworkLive);
  const aiFn = useServerFn(getClassworkAiStatus);
  const markFn = useServerFn(setClassworkMark);
  const markNowFn = useServerFn(markClassworkNow);
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState(emptyQuestions);
  const [setId, setSetId] = useState<string | null>(null);
  const sets = useQuery({ queryKey: ["classwork", classId], queryFn: () => listFn({ data: { classId: classId! } }), enabled: !!classId });
  const ai = useQuery({ queryKey: ["classwork-ai"], queryFn: () => aiFn() });
  const live = useQuery({
    queryKey: ["classwork-live", classId, setId],
    queryFn: () => liveFn({ data: { classId: classId!, setId: setId! } }),
    enabled: !!classId && !!setId,
    refetchInterval: 5000,
  });

  useEffect(() => { setSetId(null); }, [classId]);
  useEffect(() => {
    if (!setId && sets.data?.[0]) setSetId(sets.data[0].id);
  }, [sets.data, setId]);

  const save = useMutation({
    mutationFn: () => saveFn({
      data: {
        classId: classId!,
        title,
        questions: questions.map((question) => ({
          kind: question.kind,
          prompt: question.prompt,
          answer: question.answer,
          choices: question.kind === "mc" ? question.choices.split("\n").map((line) => line.trim()).filter(Boolean) : undefined,
        })),
      },
    }),
    onSuccess: async (saved) => {
      toast.success("Classwork saved.");
      setTitle("");
      setQuestions(emptyQuestions());
      setSetId(saved.id);
      await qc.invalidateQueries({ queryKey: ["classwork", classId] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save that classwork."),
  });

  async function changeMark(answerId: string, mark: ClassworkMark) {
    try {
      await markFn({ data: { answerId, mark } });
      await qc.invalidateQueries({ queryKey: ["classwork-live", classId, setId] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change that mark.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Classwork" subtitle="Add about 5 questions before a lesson. Students do not see classwork yet." />
      {ai.data && !ai.data.ready ? <p className="rounded-md border bg-card px-4 py-3 text-sm">{ai.data.message}</p> : null}
      {!classId ? <Empty>Choose a class first.</Empty> : (
        <>
          <Section title="Add classwork" note="Write each question and the answer or marking steps. Types are MC, short answer, and long question.">
            <div className="space-y-4">
              <div>
                <Label htmlFor="classwork-title">Title</Label>
                <Input id="classwork-title" className="mt-1" value={title} onChange={(event) => setTitle(event.target.value)} />
              </div>
              {questions.map((question, index) => (
                <div key={index} className="space-y-2 rounded-md border p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="font-medium">Question {index + 1}</p>
                    <Select value={question.kind} onValueChange={(value) => setQuestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, kind: value as ClassworkKind } : item))}>
                      <SelectTrigger className="h-11 w-44" aria-label={`Question ${index + 1} type`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mc">MC</SelectItem>
                        <SelectItem value="short">Short answer</SelectItem>
                        <SelectItem value="long">Long question</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Textarea aria-label={`Question ${index + 1}`} value={question.prompt} onChange={(event) => setQuestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, prompt: event.target.value } : item))} />
                  {question.kind === "mc" ? (
                    <div>
                      <Label>Choices, one on each line</Label>
                      <Textarea className="mt-1" value={question.choices} onChange={(event) => setQuestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, choices: event.target.value } : item))} />
                    </div>
                  ) : null}
                  <div>
                    <Label>{question.kind === "long" ? "Marking steps" : "Answer"}</Label>
                    <Textarea className="mt-1" value={question.answer} onChange={(event) => setQuestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, answer: event.target.value } : item))} />
                  </div>
                </div>
              ))}
              <Button type="button" disabled={!title.trim() || save.isPending} onClick={() => save.mutate()}>Save classwork</Button>
            </div>
          </Section>
          <Section title="Previous classwork" note="Open an earlier classwork to look back at the questions and the live marks.">
            {sets.data?.length ? (
              <ul className="space-y-2">
                {sets.data.map((set) => (
                  <li key={set.id}>
                    <button type="button" className={`flex min-h-11 w-full items-center justify-between rounded-md border px-3 text-left ${set.id === setId ? "bg-accent" : "bg-card"}`} onClick={() => setSetId(set.id)}>
                      <span>{set.title}</span>
                      <span className="text-sm text-muted-foreground">{new Date(set.created_at).toLocaleString("en-HK", { timeZone: "Asia/Hong_Kong" })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <Empty>No classwork yet.</Empty>}
          </Section>
          <Section title="Live view" note="Idle means the student opened the work and then did not tap or type for 3 minutes.">
            {sets.data?.length ? (
              <div className="mb-4">
                <Select value={setId ?? ""} onValueChange={setSetId}>
                  <SelectTrigger className="h-11 w-72" aria-label="Classwork"><SelectValue placeholder="Choose classwork" /></SelectTrigger>
                  <SelectContent>{sets.data.map((set) => <SelectItem key={set.id} value={set.id}>{set.title}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            ) : <Empty>No classwork yet.</Empty>}
            {live.data ? (
              <div className="space-y-4">
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <Group title="Right" names={live.data.groups.right} />
                  <Group title="Wrong" names={live.data.groups.wrong} />
                  <Group title="Done" names={live.data.groups.done} />
                  <Group title="Not done" names={live.data.groups.notDone} />
                  <Group title="Idle" names={live.data.groups.idle} />
                  <Group title="Never opened the app" names={live.data.groups.neverOpened} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => void markNowFn({ data: { setId: setId! } }).then(() => qc.invalidateQueries({ queryKey: ["classwork-live", classId, setId] }))}>Mark waiting answers</Button>
                  {setId ? <Link to="/classwork/do" search={{ set: setId }} className="inline-flex min-h-11 items-center rounded-md border px-4 text-sm">Preview doing page</Link> : null}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Name</th>
                        <th className="py-2 pr-3 font-medium">Work</th>
                        <th className="py-2 pr-3 font-medium">Result</th>
                        <th className="py-2 font-medium">Marks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {live.data.students.map((student) => (
                        <tr key={student.studentId} className="border-b align-top">
                          <td className="py-2 pr-3">{student.classLabel} {student.classNumber}. {student.name}</td>
                          <td className="py-2 pr-3">{student.neverOpenedApp ? "Never opened the app" : student.idle ? "Idle" : student.done ? "Done" : student.openedWork ? "Opened" : "Not done"}</td>
                          <td className="py-2 pr-3">{student.result === "right" ? "Right" : student.result === "wrong" ? "Wrong" : student.done ? "Waiting" : "—"}</td>
                          <td className="py-2">
                            <div className="space-y-2">
                              {student.answers.map((answer, index) => (
                                <div key={answer.questionId} className="flex flex-wrap items-center gap-2">
                                  <span>Q{index + 1}: {answer.response || "—"} {answer.mark ? `(${answer.mark})` : ""}{answer.note ? ` ${answer.note}` : ""}</span>
                                  {answer.answerId ? (
                                    <>
                                      <Button type="button" size="sm" variant="outline" onClick={() => void changeMark(answer.answerId!, "right")}>Right</Button>
                                      <Button type="button" size="sm" variant="outline" onClick={() => void changeMark(answer.answerId!, "wrong")}>Wrong</Button>
                                      <Button type="button" size="sm" variant="outline" onClick={() => void changeMark(answer.answerId!, "partial")}>Partial</Button>
                                    </>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </Section>
        </>
      )}
    </div>
  );
}

function Group({ title, names }: { title: string; names: string[] }) {
  return (
    <div className="rounded-md border p-3">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{names.length ? names.join(", ") : "None"}</p>
    </div>
  );
}
