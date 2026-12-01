import type { Kind } from "@/lib/scoring";

export type MarkFocus = "all" | "below-mean" | "failed" | "top3";
export type PaperGroup = "cq" | "sq" | "other" | "exam";

export const PAPER_GROUPS: { id: PaperGroup; label: string }[] = [
  { id: "cq", label: "Chapter Quiz (CQ)" },
  { id: "sq", label: "Section Quiz (SQ)" },
  { id: "other", label: "Other Quizzes" },
  { id: "exam", label: "Tests and Exams" },
];

const EXAMS = new Set<Kind>(["TERM", "MOCK", "FINAL1", "FINAL2"]);

/** Homework stays outside these groups and shows only when every paper is selected. */
export function paperGroup(kind: Kind): PaperGroup | "homework" {
  if (kind === "CQ") return "cq";
  if (kind === "SQ") return "sq";
  if (EXAMS.has(kind)) return "exam";
  if (kind === "HW") return "homework";
  return "other";
}

export function togglePaper(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
}

/** An empty selection means every paper. Absent and blank marks stay out of the narrower mark views. */
export function visiblePapers<T extends { pct: number | "ABS" | null; average: number | null; group: PaperGroup | "homework"; top3?: boolean }>(
  papers: readonly T[],
  selected: readonly string[],
  focus: MarkFocus = "all",
): T[] {
  const groups = new Set(PAPER_GROUPS.map((group) => group.id));
  const picked = selected.filter((id): id is PaperGroup => groups.has(id as PaperGroup));
  return papers.filter((paper) => {
    if (picked.length > 0 && (paper.group === "homework" || !picked.includes(paper.group))) return false;
    if (focus === "all") return true;
    if (focus === "top3") return paper.top3 === true;
    if (typeof paper.pct !== "number") return false;
    if (focus === "failed") return paper.pct < 50;
    return paper.average != null && paper.pct < paper.average;
  });
}
