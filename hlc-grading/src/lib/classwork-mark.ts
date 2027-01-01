import {
  AI_KEY_MISSING,
  GROK_MARK_FAILED,
  GROK_MARK_UNREADABLE,
  GROK_UNREACHABLE,
  classworkFailureText,
  classworkMarkNote,
  grokApiKey,
  grokResponseText,
  parseGrokMark,
  type ClassworkKind,
  type ClassworkMark,
} from "@/lib/classwork";

const GROK_URL = "https://api.grok.com/v1/responses";
const GROK_MODEL = "grok-4.7";

export type ClassworkMarkResult =
  | { ok: true; mark: ClassworkMark; note: string }
  | { ok: false; message: string };

export async function markClassworkAnswer(input: {
  kind: ClassworkKind;
  prompt: string;
  answer: string;
  response: string;
  choices?: string[] | null;
  questionImage?: string | null;
  ink?: string | null;
}): Promise<ClassworkMarkResult> {
  const key = grokApiKey();
  if (!key) return { ok: false, message: AI_KEY_MISSING };
  const steps = input.kind === "long"
    ? "Mark this long question by the marking steps. Award right if the steps are met, partial if some steps are met, and wrong if the steps are not met. In note, write the step comments. If the mark is wrong, say what was wrong. If the mark is partial, say what was incomplete."
    : input.kind === "mc"
      ? "Mark this multiple-choice answer. The student chose A, B, C, or D. Use right or wrong. If the mark is wrong, say what was wrong."
      : input.ink
        ? "Mark this handwritten answer at once. Use right or wrong. If the mark is wrong, say what was wrong."
        : "Mark this typed short answer. Use right or wrong. If the mark is wrong, say what was wrong.";
  const imageNote = input.kind === "long"
    ? "The question is in the first image. The student's handwritten work is in the second image."
    : "The question is in the image. The student's answer is in the text below.";
  const text = [
    "You mark one classwork answer.",
    steps,
    imageNote,
    "Reply with JSON only: {\"mark\":\"right\"|\"wrong\"|\"partial\",\"note\":\"short reason or step comments\"}.",
    `Question type: ${input.kind}`,
    input.prompt ? `Question label: ${input.prompt}` : "",
    input.choices?.length ? `Choices: ${input.choices.join(" | ")}` : "",
    `Answer or marking notes: ${input.answer}`,
    input.response ? `Student response: ${input.response}` : "",
  ].filter(Boolean).join("\n");

  const content: Array<Record<string, string>> = [{ type: "input_text", text }];
  if (input.questionImage) content.push({ type: "input_image", image_url: input.questionImage });
  if (input.ink) content.push({ type: "input_image", image_url: input.ink });

  let response: Response;
  try {
    response = await fetch(GROK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: GROK_MODEL,
        input: input.questionImage || input.ink ? [{ role: "user", content }] : text,
      }),
    });
  } catch {
    return { ok: false, message: GROK_UNREACHABLE };
  }
  if (!response.ok) return { ok: false, message: classworkFailureText(`${GROK_MARK_FAILED} (${response.status})`) };
  const marked = parseGrokMark(grokResponseText(await response.json()));
  if (!marked) return { ok: false, message: GROK_MARK_UNREADABLE };
  return { ok: true, mark: marked.mark, note: classworkMarkNote(marked.mark, marked.note) };
}
