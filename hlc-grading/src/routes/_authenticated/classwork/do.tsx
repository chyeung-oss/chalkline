import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getClassworkDoing, saveClassworkAnswers, touchClasswork } from "@/lib/classwork.functions";
import { canOpenClassworkDoing, classworkExportHtml, classworkExportText, classworkMarkWord, classworkResultNote, type ClassworkKind } from "@/lib/classwork";
import { blockedClassworkPath } from "@/lib/classroom";
import { McChoices } from "@/components/mc-choices";
import { ShortAnswer } from "@/components/short-answer";
import { WritingPad } from "@/components/writing-pad";
import { Empty, PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/classwork/do")({
  validateSearch: (search: Record<string, unknown>) => ({ set: typeof search["set"] === "string" ? search["set"] : undefined }),
  beforeLoad: ({ context }) => {
    if (!canOpenClassworkDoing(context.role, context.email)) throw redirect({ to: blockedClassworkPath(context.role, context.email) });
  },
  head: () => ({ meta: [{ title: "Classwork, HLC Grading Portal" }, { name: "description", content: "Do the classwork for this lesson." }] }),
  component: ClassworkDoingPage,
});

type DraftAnswer = { response: string; ink: string };

function questionNote(kind: ClassworkKind): string {
  if (kind === "mc") return "Choose A, B, C, or D.";
  if (kind === "short") return "Type the answer. Use the math keyboard for symbols such as power and square root.";
  return "Write only inside the writing area. Undo takes back the last stroke. Erase clears the writing area.";
}

function ClassworkDoingPage() {
  const { set } = Route.useSearch();
  const doingFn = useServerFn(getClassworkDoing);
  const saveFn = useServerFn(saveClassworkAnswers);
  const touchFn = useServerFn(touchClasswork);
  const doing = useQuery({ queryKey: ["classwork-doing", set ?? null], queryFn: () => doingFn({ data: { setId: set ?? null } }) });
  const [draft, setDraft] = useState<Record<string, DraftAnswer>>({});
  const [exported, setExported] = useState("");

  useEffect(() => {
    if (!doing.data?.set) return;
    const next: Record<string, DraftAnswer> = {};
    for (const question of doing.data.set.questions) {
      next[question.id] = {
        response: question.kind === "long" ? "" : (question.response ?? ""),
        ink: question.ink ?? "",
      };
    }
    setDraft(next);
    setExported("");
  }, [doing.data]);

  function noteActivity() {
    if (!doing.data?.set || doing.data.preview) return;
    void touchFn({ data: { setId: doing.data.set.id } }).catch(() => undefined);
  }

  const locked = Boolean(doing.data?.set?.submitted || doing.data?.preview);

  const save = useMutation({
    mutationFn: (submit: boolean) => saveFn({
      data: {
        setId: doing.data!.set!.id,
        submit,
        answers: doing.data!.set!.questions.map((question) => ({
          questionId: question.id,
          response: draft[question.id]?.response ?? "",
          ink: draft[question.id]?.ink ?? "",
        })),
      },
    }),
    onSuccess: async (result) => {
      if (result.message) toast.error(result.message);
      else toast.success("Answers saved.");
      await doing.refetch();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save those answers."),
  });

  if (doing.isPending) return <p>Loading…</p>;
  if (!doing.data?.set) return <><PageHeader title="Classwork" /><Empty>No classwork yet.</Empty></>;

  const marked = doing.data.set.submitted && doing.data.set.questions.every((question) => question.mark);
  const exportInput = {
    title: doing.data.set.title,
    questions: doing.data.set.questions.map((question) => ({
      position: question.position,
      kind: question.kind,
      prompt: question.prompt,
      response: question.response,
      mark: question.mark,
      note: question.note,
      image: question.image,
      ink: question.ink,
    })),
  };
  const exportText = classworkExportText(exportInput);

  async function exportResult() {
    setExported(exportText);
    const html = classworkExportHtml(exportInput);
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${doing.data!.set!.title.replaceAll(/[^\w.-]+/g, "-") || "classwork"}.html`;
    link.click();
    URL.revokeObjectURL(url);
    try {
      await navigator.clipboard.writeText(exportText);
      toast.success("Result copied. The answers are in the downloaded page.");
    } catch {
      toast.success("Result is ready. The answers are in the downloaded page.");
    }
  }

  return (
    <div className="space-y-6" onPointerDown={noteActivity}>
      <PageHeader title={doing.data.set.title} subtitle={doing.data.preview ? "Teacher preview. MC uses A, B, C, or D. Short answers are typed. Long questions are written." : "Answer each question, then save or hand in."} />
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
        <Section key={question.id} title={`Question ${question.position}`} note={questionNote(question.kind)}>
          {question.image ? <img src={question.image} alt={`Question ${question.position}`} className="mb-3 max-h-80 rounded-md border" /> : <p className="mb-3 text-sm text-muted-foreground">No question image.</p>}
          {question.kind === "mc" ? (
            <McChoices
              value={draft[question.id]?.response ?? ""}
              disabled={locked}
              onChoose={(choice) => { setDraft((current) => ({ ...current, [question.id]: { response: choice, ink: "" } })); noteActivity(); }}
            />
          ) : null}
          {question.kind === "short" ? (
            <ShortAnswer
              value={draft[question.id]?.response ?? ""}
              disabled={locked}
              onChange={(response) => { setDraft((current) => ({ ...current, [question.id]: { response, ink: "" } })); noteActivity(); }}
            />
          ) : null}
          {question.kind === "long" ? (
            <WritingPad
              ink={draft[question.id]?.ink ?? ""}
              disabled={locked}
              onInk={(ink) => { setDraft((current) => ({ ...current, [question.id]: { response: "", ink } })); noteActivity(); }}
            />
          ) : null}
        </Section>
      ))}
      {doing.data.preview || doing.data.set.submitted ? null : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate(false)}>Save answers</Button>
          <Button type="button" disabled={save.isPending} onClick={() => save.mutate(true)}>Hand in</Button>
        </div>
      )}
      {doing.data.set.submitted ? (
        <Section title="Result" note={marked ? "Each question shows Right or Wrong, and what was wrong. A partial mark says what was incomplete." : (doing.data.set.markingMessage ?? "This answer has not been marked yet.")}>
          <div className="space-y-4">
            {doing.data.set.questions.map((question) => (
              <div key={question.id} className="rounded-md border p-3">
                <p className="font-medium">Question {question.position}</p>
                {question.image ? <img src={question.image} alt={`Question ${question.position}`} className="mt-2 max-h-48 rounded-md border" /> : null}
                {question.kind === "long" ? (
                  <>
                    <p className="mt-2 text-sm">Written work</p>
                    {question.ink ? <img src={question.ink} alt={`Written work for question ${question.position}`} className="mt-1 max-h-48 rounded-md border" /> : <p className="text-sm">—</p>}
                  </>
                ) : (
                  <p className="mt-2 text-sm">Your answer: {question.response || "—"}</p>
                )}
                <p className="mt-2 text-sm">Result: {classworkMarkWord(question.mark)}</p>
                {classworkResultNote(question.mark, question.note) ? <p className="text-sm">{classworkResultNote(question.mark, question.note)}</p> : null}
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
