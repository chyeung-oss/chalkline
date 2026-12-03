import type { Kind } from "@/lib/scoring";

export type MarkFocus = "all" | "below-mean" | "failed" | "top3";
export type PaperGroup = "homework" | "cq" | "sq" | "other" | "exam";

export const PAPER_GROUPS: { id: Exclude<PaperGroup, "homework">; label: string }[] = [
  { id: "cq", label: "Chapter Quiz (CQ)" },
  { id: "sq", label: "Section Quiz (SQ)" },
  { id: "other", label: "Other Quizzes" },
  { id: "exam", label: "Tests and Exams" },
];

/** One Homework choice, beside the quiz and exam groups. Paper titles are not filters. */
export const DASHBOARD_PAPER_GROUPS: { id: PaperGroup; label: string }[] = [
  { id: "homework", label: "Homework" },
  ...PAPER_GROUPS,
];

const GROUP_IDS = new Set<PaperGroup>(DASHBOARD_PAPER_GROUPS.map((group) => group.id));
const EXAMS = new Set<Kind>(["TERM", "MOCK", "FINAL1", "FINAL2"]);

export function paperGroup(kind: Kind): PaperGroup {
  if (kind === "HW") return "homework";
  if (kind === "CQ") return "cq";
  if (kind === "SQ") return "sq";
  if (EXAMS.has(kind)) return "exam";
  return "other";
}

export function togglePaper(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
}

/** An empty selection means every paper. A paper title is ignored. Absent and blank marks stay out of the narrower mark views, except homework chosen on its own. */
export function visiblePapers<T extends { pct: number | "ABS" | null; average: number | null; group: PaperGroup; top3?: boolean }>(
  papers: readonly T[],
  selected: readonly string[],
  focus: MarkFocus = "all",
): T[] {
  const picked = selected.filter((id): id is PaperGroup => GROUP_IDS.has(id as PaperGroup));
  const homeworkOnly = picked.length === 1 && picked[0] === "homework";
  return papers.filter((paper) => {
    if (picked.length > 0 && !picked.includes(paper.group)) return false;
    if (homeworkOnly) return true;
    if (focus === "all") return true;
    if (focus === "top3") return paper.top3 === true;
    if (typeof paper.pct !== "number") return false;
    if (focus === "failed") return paper.pct < 50;
    return paper.average != null && paper.pct < paper.average;
  });
}
