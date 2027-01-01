import { GRADE_VALUE, isGrade, type Kind } from "@/lib/scoring";

export type PaperEffect = "glow" | "full" | "low" | null;

type PaperMark = {
  kind: Kind;
  absent: boolean;
  grade: string | null;
  score: number | null;
  total: number | null;
};

/** A report-card part is out of 200. 180 or more glows, 200 is a full mark, and under 100 is red. */
export function rankingScoreEffect(value: number | null | undefined): PaperEffect {
  if (value == null) return null;
  return paperScoreEffect({ kind: "SQ", absent: false, grade: null, score: value, total: 200 });
}

/** A shown percentage. 90 or more glows, 100 is a full mark, and under 50 is red. */
export function percentScoreEffect(pct: number | null | undefined): PaperEffect {
  if (pct == null) return null;
  return paperScoreEffect({ kind: "SQ", absent: false, grade: null, score: pct, total: 100 });
}

/** 90% or more glows. A full mark, including homework A, gets the colorful glow. Under 50% is red. ABS, blank, and missing marks do neither. A- is 90 and glows. C+ is 50 and stays plain. */
export function paperScoreEffect(paper: PaperMark): PaperEffect {
  if (paper.absent) return null;
  if (paper.kind === "HW") {
    if (!isGrade(paper.grade)) return null;
    if (paper.grade === "A") return "full";
    if (GRADE_VALUE[paper.grade] >= 90) return "glow";
    if (GRADE_VALUE[paper.grade] < 50) return "low";
    return null;
  }
  if (paper.score == null || paper.total == null || !(paper.total > 0)) return null;
  if (paper.score === paper.total) return "full";
  const pct = paper.score / paper.total;
  if (pct >= 0.9) return "glow";
  if (pct < 0.5) return "low";
  return null;
}
