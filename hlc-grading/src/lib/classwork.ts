import { ICON_TESTER_EMAIL } from "@/lib/portrait-gate";

export const CLASSWORK_IDLE_MS = 3 * 60 * 1000;
export const CLASSWORK_QUESTION_START = 1;
export const CLASSWORK_QUESTION_MIN = 1;
export const CLASSWORK_QUESTION_MAX = 8;
export const CLASSWORK_PREVIEW_EMAIL = ICON_TESTER_EMAIL;
export const AI_KEY_MISSING = "The AI key is not set yet.";

export type ClassworkKind = "mc" | "short" | "long";
export type ClassworkMark = "right" | "wrong" | "partial";
export type ClassworkDraftQuestion = { id: string; kind: ClassworkKind; image: string; answer: string };
export const MC_CHOICES = ["A", "B", "C", "D"] as const;
export type McChoice = (typeof MC_CHOICES)[number];

export function emptyClassworkQuestion(): ClassworkDraftQuestion {
  return { id: crypto.randomUUID(), kind: "short", image: "", answer: "" };
}

export function startClassworkQuestions(): ClassworkDraftQuestion[] {
  return Array.from({ length: CLASSWORK_QUESTION_START }, emptyClassworkQuestion);
}

export function canAddClassworkQuestion(count: number): boolean {
  return count < CLASSWORK_QUESTION_MAX;
}

export function canRemoveClassworkQuestion(count: number): boolean {
  return count > CLASSWORK_QUESTION_MIN;
}

export function addClassworkQuestion(questions: ClassworkDraftQuestion[]): ClassworkDraftQuestion[] {
  if (!canAddClassworkQuestion(questions.length)) return questions;
  return [...questions, emptyClassworkQuestion()];
}

export function removeClassworkQuestion(questions: ClassworkDraftQuestion[], index: number): ClassworkDraftQuestion[] {
  if (!canRemoveClassworkQuestion(questions.length)) return questions;
  if (index < 0 || index >= questions.length) return questions;
  return questions.filter((_, itemIndex) => itemIndex !== index);
}

export function isMcChoice(value: string | null | undefined): value is McChoice {
  return value === "A" || value === "B" || value === "C" || value === "D";
}

export function canPreviewClasswork(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === CLASSWORK_PREVIEW_EMAIL;
}

export function canOpenClassworkDoing(role: string, email: string | null | undefined): boolean {
  return role === "teacher" || (role === "student" && canPreviewClasswork(email));
}

export function grokApiKey(env: Record<string, string | undefined> = process.env): string | null {
  const key = env["XAI_API_KEY"]?.trim();
  return key ? key : null;
}

export function classworkIdle(openedAt: string | null | undefined, lastActivityAt: string | null | undefined, submittedAt: string | null | undefined, now = Date.now()): boolean {
  if (!openedAt || submittedAt) return false;
  const last = Date.parse(lastActivityAt || openedAt);
  return Number.isFinite(last) && now - last >= CLASSWORK_IDLE_MS;
}

export function classworkResult(marks: Array<ClassworkMark | null | undefined>): "right" | "wrong" | "waiting" | null {
  if (!marks.length) return null;
  if (marks.some((mark) => mark == null)) return "waiting";
  if (marks.every((mark) => mark === "right")) return "right";
  return "wrong";
}

export function parseGrokMark(text: string): { mark: ClassworkMark; note: string } | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as { mark?: unknown; note?: unknown };
    if (parsed.mark !== "right" && parsed.mark !== "wrong" && parsed.mark !== "partial") return null;
    return { mark: parsed.mark, note: typeof parsed.note === "string" ? parsed.note : "" };
  } catch {
    return null;
  }
}

export function classworkMarkWord(mark: ClassworkMark | null | undefined): string {
  if (mark === "right") return "Right";
  if (mark === "wrong") return "Wrong";
  if (mark === "partial") return "Partial";
  return "Waiting";
}

export function classworkExportText(input: {
  title: string;
  questions: Array<{
    position: number;
    kind: ClassworkKind;
    prompt: string;
    response: string;
    mark: ClassworkMark | null;
    note: string | null;
    image?: string | null;
    ink?: string | null;
  }>;
}): string {
  const lines = [input.title, ""];
  for (const question of input.questions) {
    lines.push(`Question ${question.position}`);
    if (question.image) lines.push("Question image: included");
    else if (question.prompt) lines.push(question.prompt);
    if (question.kind === "long") lines.push(question.ink ? "Written work: image included" : "Written work: —");
    else lines.push(`Your answer: ${question.response || "—"}`);
    lines.push(`Result: ${classworkMarkWord(question.mark)}`);
    if (question.kind === "long") lines.push(`Step comments: ${question.note?.trim() || "—"}`);
    else if (question.note?.trim()) lines.push(`Comment: ${question.note.trim()}`);
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

export function classworkExportHtml(input: {
  title: string;
  questions: Array<{
    position: number;
    kind: ClassworkKind;
    image?: string | null;
    ink?: string | null;
    response?: string | null;
    mark: ClassworkMark | null;
    note: string | null;
  }>;
}): string {
  const blocks = input.questions.map((question) => {
    const comments = question.kind === "long"
      ? `<p>Step comments: ${escapeHtml(question.note?.trim() || "—")}</p>`
      : question.note?.trim() ? `<p>Comment: ${escapeHtml(question.note.trim())}</p>` : "";
    const answer = question.kind === "long"
      ? (question.ink ? `<p>Written work</p><img alt="Written work for question ${question.position}" src="${question.ink}" />` : `<p>Written work: —</p>`)
      : `<p>Your answer: ${escapeHtml(question.response?.trim() || "—")}</p>`;
    return [
      `<section>`,
      `<h2>Question ${question.position}</h2>`,
      question.image ? `<p>Question</p><img alt="Question ${question.position}" src="${question.image}" />` : "",
      answer,
      `<p>Result: ${classworkMarkWord(question.mark)}</p>`,
      comments,
      `</section>`,
    ].filter(Boolean).join("");
  });
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(input.title)}</title></head><body><h1>${escapeHtml(input.title)}</h1>${blocks.join("")}</body></html>`;
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function grokResponseText(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const output = (body as { output?: unknown }).output;
  if (!Array.isArray(output)) return "";
  const parts: string[] = [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as { content?: unknown }).content;
    if (!Array.isArray(content)) continue;
    for (const piece of content) {
      if (piece && typeof piece === "object" && typeof (piece as { text?: unknown }).text === "string") {
        parts.push((piece as { text: string }).text);
      }
    }
  }
  return parts.join("\n");
}
