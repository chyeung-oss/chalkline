import { ICON_TESTER_EMAIL } from "@/lib/portrait-gate";

export const CLASSWORK_IDLE_MS = 3 * 60 * 1000;
export const CLASSWORK_QUESTION_COUNT = 5;
export const CLASSWORK_PREVIEW_EMAIL = ICON_TESTER_EMAIL;
export const AI_KEY_MISSING = "The AI key is not set yet.";

export type ClassworkKind = "mc" | "short" | "long";
export type ClassworkMark = "right" | "wrong" | "partial";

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
  }>;
}): string {
  const lines = [input.title, ""];
  for (const question of input.questions) {
    lines.push(`Question ${question.position}`);
    lines.push(question.prompt);
    lines.push(`Your answer: ${question.response || "—"}`);
    lines.push(`Result: ${classworkMarkWord(question.mark)}`);
    if (question.kind === "long") lines.push(`Step comments: ${question.note?.trim() || "—"}`);
    else if (question.note?.trim()) lines.push(`Comment: ${question.note.trim()}`);
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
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
