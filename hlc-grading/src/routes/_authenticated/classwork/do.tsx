import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getClassworkDoing, saveClassworkAnswers, touchClasswork } from "@/lib/classwork.functions";
import { canOpenClassworkDoing, classworkExportText, classworkMarkWord } from "@/lib/classwork";
import { Empty, PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/classwork/do")({
  validateSearch: (search: Record<string, unknown>) => ({ set: typeof search["set"] === "string" ? search["set"] : undefined }),
  beforeLoad: ({ context }) => {
    if (!canOpenClassworkDoing(context.role, context.email)) throw redirect({ to: "/dashboard" });
  },
  head: () => ({ meta: [{ title: "Classwork, HLC Grading Portal" }, { name: "description", content: "Do the classwork for this lesson." }] }),
  component: ClassworkDoingPage,
});

function ClassworkDoingPage() {
  const { set } = Route.useSearch();
  const doingFn = useServerFn(getClassworkDoing);
  const saveFn = useServerFn(saveClassworkAnswers);
  const touchFn = useServerFn(touchClasswork);
  const doing = useQuery({ queryKey: ["classwork-doing", set ?? null], queryFn: () => doingFn({ data: { setId: set ?? null } }) });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [exported, setExported] = useState("");

  useEffect(() => {
    if (!doing.data?.set) return;
    const next: Record<string, string> = {};
    for (const question of doing.data.set.questions) next[question.id] = question.response;
    setDraft(next);
    setExported("");
  }, [doing.data]);

  function noteActivity() {
    if (!doing.data?.set || doing.data.preview) return;
    void touchFn({ data: { setId: doing.data.set.id } }).catch(() => undefined);
  }

  const save = useMutation({
    mutationFn: (submit: boolean) => saveFn({
      data: {
        setId: doing.data!.set!.id,
        submit,
        answers: doing.data!.set!.questions.map((question) => ({ questionId: question.id, response: draft[question.id] ?? "" })),
      },
    }),
    onSuccess: async (result) => {
      toast.success(result.message ?? "Answers saved.");
      await doing.refetch();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save those answers."),
  });

  if (doing.isPending) return <p>Loading…</p>;
  if (!doing.data?.set) return <><PageHeader title="Classwork" /><Empty>No classwork yet.</Empty></>;

  const marked = doing.data.set.submitted && doing.data.set.questions.every((question) => question.mark);
  const exportText = classworkExportText({
    title: doing.data.set.title,
    questions: doing.data.set.questions.map((question) => ({
      position: question.position,
      kind: question.kind,
      prompt: question.prompt,
      response: question.response,
      mark: question.mark,
      note: question.note,
    })),
  });

  async function exportResult() {
    setExported(exportText);
    try {
      await navigator.clipboard.writeText(exportText);
      toast.success("Result copied. You can paste it into your notes.");
    } catch {
      toast.success("Result is ready to copy into your notes.");
    }
  }

  return (
    <div className="space-y-6" onPointerDown={noteActivity} onKeyDown={noteActivity}>
      <PageHeader title={doing.data.set.title} subtitle={doing.data.preview ? "Teacher preview. Students do not see this page yet." : "Answer each question, then save or hand in."} />
      {doing.data.sets.length > 0 ? (
        <Section title="Previous classwork" note="Open an earlier classwork to look back at it.">
          <ul className="space-y-2">
            {doing.data.sets.map((item) => (
              <li key={item.id}>
                <Link to="/classwork/do" search={{ set: item.id }} className={`flex min-h-11 items-center justify-between rounded-md border px-3 ${item.id === doing.data?.set?.id ? "bg-accent" : "bg-card"}`}>
                  <span>{item.title}</span>
                  <span className="text-sm text-muted-foreground">{new Date(item.created_at).toLocaleString("en-HK", { timeZone: "Asia/Hong_Kong" })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {doing.data.set.questions.map((question) => (
        <Section key={question.id} title={`Question ${question.position}`}>
          <p className="mb-3">{question.prompt}</p>
          {question.kind === "mc" ? (
            <div className="space-y-2">
              {question.choices.map((choice) => (
                <label key={choice} className="flex min-h-11 items-center gap-2">
                  <input type="radio" name={question.id} checked={draft[question.id] === choice} disabled={doing.data.set?.submitted || doing.data.preview} onChange={() => { setDraft((current) => ({ ...current, [question.id]: choice })); noteActivity(); }} />
                  <span>{choice}</span>
                </label>
              ))}
            </div>
          ) : (
            <Textarea value={draft[question.id] ?? ""} disabled={doing.data.set?.submitted || doing.data.preview} onChange={(event) => { setDraft((current) => ({ ...current, [question.id]: event.target.value })); noteActivity(); }} />
          )}
        </Section>
      ))}
      {doing.data.preview || doing.data.set.submitted ? null : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate(false)}>Save answers</Button>
          <Button type="button" disabled={save.isPending} onClick={() => save.mutate(true)}>Hand in</Button>
        </div>
      )}
      {doing.data.set.submitted ? (
        <Section title="Result" note={marked ? "Each question, your answer, and the mark. A long question also shows the step comments." : "Marking waits until the answers are marked."}>
          <div className="space-y-4">
            {doing.data.set.questions.map((question) => (
              <div key={question.id} className="rounded-md border p-3">
                <p className="font-medium">Question {question.position}</p>
                <p className="mt-1">{question.prompt}</p>
                <p className="mt-2 text-sm">Your answer: {question.response || "—"}</p>
                <p className="text-sm">Result: {classworkMarkWord(question.mark)}</p>
                {question.kind === "long" ? <p className="text-sm">Step comments: {question.note?.trim() || "—"}</p> : question.note ? <p className="text-sm">Comment: {question.note}</p> : null}
              </div>
            ))}
            {marked ? <Button type="button" onClick={() => void exportResult()}>Export result</Button> : null}
            {exported ? <Textarea readOnly value={exported} aria-label="Exported result" /> : null}
          </div>
        </Section>
      ) : null}
    </div>
  );
}
