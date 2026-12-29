import { withGradingSiteLink } from "./site-link";

// Pure grading rules. Every part (A1, A2, A3) is out of 200.

export type Kind = "HW" | "SQ" | "CQ" | "DAILY" | "TERM" | "MOCK" | "FINAL1" | "FINAL2";
export const KINDS = ["HW", "SQ", "CQ", "DAILY", "TERM", "MOCK", "FINAL1", "FINAL2"] as const satisfies readonly Kind[];
export const TEST_KINDS = ["SQ", "CQ", "TERM", "MOCK", "FINAL1", "FINAL2"] as const satisfies readonly Kind[];
export function isTestKind(kind: Kind): boolean {
  return (TEST_KINDS as readonly string[]).includes(kind);
}
export const KIND_LABEL: Record<Kind, string> = {
  HW: "Homework",
  SQ: "Section quiz",
  CQ: "Chapter quiz",
  DAILY: "Daily performance",
  TERM: "Term test",
  MOCK: "Mock exam",
  FINAL1: "Final exam P1",
  FINAL2: "Final exam P2",
};
export const GRADES = ["A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D", "F"] as const;
export type Grade = (typeof GRADES)[number];
export const GRADE_VALUE: Record<Grade, number> = {
  A: 100, "A-": 90, "B+": 80, B: 70, "B-": 60, "C+": 50, C: 40, "C-": 30, D: 20, F: 0,
};
export const CA_WEIGHTS = { HW: 30, SQ: 20, CQ: 30, MOCK: 10, DAILY: 10 } as const;

export interface Assessment { id: string; kind: Kind; title: string; total: number | null; position: number; givenOn?: string | null; correctionDue?: string | null }
export interface Student { id: string; student_number: string; class_label: string; class_number: number; name: string; practice?: boolean; last_seen_at?: string | null }

function countedStudents(students: Student[]) {
  return students.filter((student) => !student.practice);
}
export interface Score { assessment_id: string; student_id: string; grade: string | null; score: number | null; absent: boolean; requiz_done: boolean }

export type ScoreMap = Map<string, Score>; // key `${assessmentId}:${studentId}`
export const key = (a: string, s: string) => `${a}:${s}`;
export function buildScoreMap(scores: Score[]): ScoreMap {
  const m: ScoreMap = new Map();
  for (const s of scores) m.set(key(s.assessment_id, s.student_id), s);
  return m;
}

export function isGrade(g: string | null | undefined): g is Grade {
  return g != null && (GRADES as readonly string[]).includes(g);
}

export const SCORE_SHEET_WARNING = "A score is missing, or a score is above the total.";

/** Blank is not entered. ABS is entered. A number may not be above the paper total. Homework letters are not scores. */
export function scoreSheetWarning(kind: Kind, total: number | null, entries: readonly { score: number | null; absent: boolean }[]): string | null {
  if (kind === "HW" || total == null || !(total > 0)) return null;
  const problem = entries.some((entry) => (!entry.absent && entry.score == null) || (entry.score != null && entry.score > total));
  return problem ? SCORE_SHEET_WARNING : null;
}

/** The mark as entered. Homework is the letter. A blank stays empty. */
export function enteredMark(kind: Kind, score: Score | undefined): string | number | null {
  if (!score) return null;
  if (kind === "HW") return score.absent ? "ABS" : (isGrade(score.grade) ? score.grade : null);
  if (score.absent) return "ABS";
  return score.score;
}

/** Percentage 0-100, "ABS", or null when blank. */
export function entryPct(a: Assessment, s: Score | undefined): number | "ABS" | null {
  if (!s) return null;
  if (a.kind === "HW") return isGrade(s.grade) ? GRADE_VALUE[s.grade] : null;
  if (s.absent) return "ABS";
  if (s.score == null || !a.total || a.total <= 0) return null;
  return (Number(s.score) / Number(a.total)) * 100;
}

function avg(xs: number[]): number | null {
  return xs.length ? xs.reduce((p, c) => p + c, 0) / xs.length : null;
}

export interface ComponentPart { pct: number | null; sat: number; absent: number }

/** Average over the papers sat. An absence is not a score. A blank score is neither sat nor absent. */
export function componentPart(list: Assessment[], studentId: string, map: ScoreMap): ComponentPart {
  const vals: number[] = [];
  let absent = 0;
  for (const a of list) {
    const s = map.get(key(a.id, studentId));
    if (!s) continue;
    if (s.absent) {
      absent++;
      continue;
    }
    const p = entryPct(a, s);
    if (typeof p === "number") vals.push(p);
  }
  return { pct: avg(vals), sat: vals.length, absent };
}

/** Full weight times the share sat. Papers not entered yet are not in that share. */
export function satWeight(base: number, sat: number, absent: number): number {
  const counted = sat + absent;
  return counted === 0 ? 0 : base * (sat / counted);
}

export interface ContinuousStanding {
  sat: number;
  counted: number;
  absencePct: number | null;
  underHalf: boolean;
  a2: number | null;
}

/** Marks sat against the continuous-assessment weight that has a score or an absence. */
export function continuousStanding(studentId: string, assessments: Assessment[], map: ScoreMap): ContinuousStanding {
  const of = (k: Kind) => assessments.filter((a) => a.kind === k);
  let sat = 0;
  let counted = 0;
  const parts = {} as Record<keyof typeof CA_WEIGHTS, ComponentPart>;
  const weights = {} as Record<keyof typeof CA_WEIGHTS, number>;
  for (const k of Object.keys(CA_WEIGHTS) as (keyof typeof CA_WEIGHTS)[]) {
    const part = componentPart(of(k), studentId, map);
    parts[k] = part;
    weights[k] = satWeight(CA_WEIGHTS[k], part.sat, part.absent);
    if (part.sat + part.absent === 0) continue;
    counted += CA_WEIGHTS[k];
    sat += weights[k];
  }
  const components = {
    HW: parts.HW.pct, SQ: parts.SQ.pct, CQ: parts.CQ.pct, MOCK: parts.MOCK.pct, DAILY: parts.DAILY.pct,
  };
  return {
    sat,
    counted,
    absencePct: counted === 0 ? null : ((counted - sat) / counted) * 100,
    underHalf: counted > 0 && sat * 2 < counted,
    a2: computeA2(components, weights),
  };
}

export interface Websams {
  a1: number | null; a2: number | null; a3: number | null; overall: number | null;
  components: Record<keyof typeof CA_WEIGHTS, number | null>;
}

/** Screen text only. Category averages, weights, earned, available, A1, A2, A3, and the report-card total stay exact until this. */
export function displayMark(value: number): string {
  return value.toFixed(1);
}

/** Oldest first. The change is the later percentage minus the earlier one, for papers stored as that kind. */
export function recentQuizChange(papers: readonly { title: string; kind: Kind; pct: number | "ABS" | null }[], kind: "SQ" | "CQ"): { older: string; newer: string; change: number } | null {
  const scored = papers.filter((paper): paper is { title: string; kind: Kind; pct: number } => paper.kind === kind && typeof paper.pct === "number");
  const older = scored[scored.length - 2];
  const newer = scored[scored.length - 1];
  if (!older || !newer) return null;
  return { older: older.title, newer: newer.title, change: newer.pct - older.pct };
}

/** The chart line. A gain rounds to the nearest tenth. Zero and a decrease are not shown as a gain. */
export function recentImprovement(papers: readonly { title: string; kind: Kind; pct: number | "ABS" | null }[], kind: "SQ" | "CQ"): string {
  const prefix = kind === "SQ" ? "Recent SQ improvement" : "Recent CQ improvement";
  const change = recentQuizChange(papers, kind);
  if (!change) return `${prefix}: Not available`;
  const rounded = Math.round(change.change * 10) / 10;
  if (!(rounded > 0)) return `${prefix}: Not available`;
  return `${prefix}: +${rounded.toFixed(1)}%`;
}

/** Axis text only. A short quiz name, with no date. This does not decide the stored kind. */
export function chartLabel(title: string): string {
  const text = title.trim();
  const jfq = text.match(/\bJFQ\s*(\d+)/i);
  if (jfq?.[1]) return `JFQ ${jfq[1]}`;
  const sq = text.match(/\bSQ\s*(\d+)\s*([a-z])?/i);
  if (sq?.[1]) return `SQ${sq[1]}${(sq[2] ?? "").toLowerCase()}`;
  const cq = text.match(/\bCQ\s*(\d+)/i);
  if (cq?.[1]) return `CQ${cq[1]}`;
  const chapterCq = text.match(/\bchapter\s+(\d+)\s+CQ\b/i);
  if (chapterCq?.[1]) return `CQ${chapterCq[1]}`;
  const chapterSq = text.match(/\bchapter\s+(\d+)\s+SQ\b/i);
  if (chapterSq?.[1]) return `SQ${chapterSq[1]}`;
  return text;
}

/** Dashboard ranking. Report-card overall, high to low. A practice student is left out. Ties share a place. */
export function overallLeaderboard(students: readonly Student[], assessments: Assessment[], map: ScoreMap) {
  const rows = students.flatMap((student) => {
    if (student.practice) return [];
    const overall = computeWebsams(student.id, assessments, map).overall;
    return overall == null ? [] : [{ studentId: student.id, name: student.name, overall }];
  }).sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name) || a.studentId.localeCompare(b.studentId));
  return rows.map((row) => ({
    studentId: row.studentId,
    name: row.name,
    overall: row.overall,
    rank: 1 + rows.filter((other) => other.overall > row.overall).length,
  }));
}

/** The letter entered for this student's homework. Blank means it has not been entered. */
export function homeworkLetter(grade: string | null | undefined, absent: boolean): string {
  if (absent) return "ABS";
  return isGrade(grade) ? grade : "not yet entered";
}

/** Nearest homework letter for a class percent. Uses GRADE_VALUE: A=100, A-=90, and so on. A tie takes the higher letter. */
export function homeworkMeanLetter(meanPercent: number | null): Grade | null {
  if (meanPercent == null) return null;
  let best: Grade = GRADES[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const grade of GRADES) {
    const distance = Math.abs(GRADE_VALUE[grade] - meanPercent);
    if (distance < bestDistance) {
      best = grade;
      bestDistance = distance;
    }
  }
  return best;
}

/** Label beside a student's own score. The mean stays the class percentage already calculated for the paper. */
export function classAverageBeside(kind: Kind, total: number | null, meanPercent: number | null): string | null {
  if (meanPercent == null) return null;
  if (kind !== "HW" && total != null && total > 0) return displayMark((meanPercent / 100) * total);
  return `${displayMark(meanPercent)}%`;
}

/** The student's own mark as a percentage, for placing it on the class Low–High bar. ABS and a blank mark stay off the bar. */
export function studentMarkPercent(paper: { kind: Kind; absent: boolean; grade: string | null; score: number | null; total: number | null }): number | null {
  if (paper.absent) return null;
  if (paper.kind === "HW") return isGrade(paper.grade) ? GRADE_VALUE[paper.grade] : null;
  if (paper.score == null || paper.total == null || !(paper.total > 0)) return null;
  return (paper.score / paper.total) * 100;
}

/** Place Low, Mean, High, and the student's mark on a 0–100 track. The track grows if a practice mark sits outside the class range. */
export function classRangeBar(low: number | null, mean: number | null, high: number | null, mine: number | null): { low: number; mean: number | null; high: number; mine: number | null } | null {
  if (low == null || high == null) return null;
  const start = mine == null ? low : Math.min(low, mine);
  const end = mine == null ? high : Math.max(high, mine);
  const span = end - start;
  const at = (value: number) => span === 0 ? 50 : ((value - start) / span) * 100;
  return { low: at(low), mean: mean == null ? null : at(mean), high: at(high), mine: mine == null ? null : at(mine) };
}

export function computeA2(
  components: Record<keyof typeof CA_WEIGHTS, number | null>,
  weights?: Partial<Record<keyof typeof CA_WEIGHTS, number>>,
): number | null {
  let earned = 0;
  let counted = false;
  for (const k of Object.keys(CA_WEIGHTS) as (keyof typeof CA_WEIGHTS)[]) {
    const p = components[k];
    const w = weights?.[k] ?? CA_WEIGHTS[k];
    if (p == null || w <= 0) continue;
    earned += (w * p) / 100;
    counted = true;
  }
  // Blank Mock and Daily add nothing, so the weight stays 100. An absence already has no weight.
  return counted ? earned * 2 : null;
}

export function computeA3(p1: number | "ABS" | null, p2: number | "ABS" | null): number | null {
  if (p1 == null && p2 == null) return null;
  const v1 = typeof p1 === "number" ? p1 : 0;
  if (p2 != null) return (0.65 * v1 + 0.35 * (typeof p2 === "number" ? p2 : 0)) * 2;
  return v1 * 2;
}

export function computeOverall(a1: number | null, a2: number | null, a3: number | null): number | null {
  if (a1 == null && a2 == null && a3 == null) return null;
  return (a1 ?? 0) * 0.2 + (a2 ?? 0) * 0.4 + (a3 ?? 0) * 0.4;
}

/** The A3, out of 200, that brings the report card to 100. A mark already at 100 has passed. The student line shows this as a percentage, never under 50%. */
export function a3StillNeeded(a1: number | null, a2: number | null, a3: number | null): { passed: true } | { passed: false; needed: number } {
  const overall = computeOverall(a1, a2, a3);
  if (overall != null && overall >= 100) return { passed: true };
  return { passed: false, needed: (100 - 0.2 * (a1 ?? 0) - 0.4 * (a2 ?? 0)) / 0.4 };
}

/** Romanized lines for a student who still needs A3. The mark itself is separate. */
export function passCheerLines(name: string, passed: boolean): string[] {
  if (passed) {
    return [
      `${name}, hou lek lek ah nei! 🎉`,
      `${name}, ho sai lei ah! ⭐`,
      `${name}, dim gai nei gum ging geh?! 😎`,
    ];
  }
  return [
    `${name}, add oil ah! 💪`,
    `${name}, ga yau ah! 🔥`,
    `${name}, cha siu siu ja! ✨`,
    `${name}, 5 hou fong hei ah! 🙌`,
  ];
}

/** One cheer for this visit. A later visit can pick again. The same visit keeps the saved line. */
export function visitPassLine(name: string, passed: boolean, store: { getItem(key: string): string | null; setItem(key: string, value: string): void }, roll: number): string {
  const lines = passCheerLines(name, passed);
  const key = `hlc-pass-line:${passed ? "passed" : "needed"}:${name}`;
  const saved = store.getItem(key);
  if (saved && lines.includes(saved)) return saved;
  const index = Math.min(lines.length - 1, Math.max(0, Math.floor(roll * lines.length)));
  const line = lines[index] ?? lines[0]!;
  store.setItem(key, line);
  return line;
}

/** The A3 still needed, as a percentage. A result under 50% is shown as 50%. A whole number has no decimal. */
export function examPercentLabel(neededOutOf200: number): string {
  const pct = Math.max(50, neededOutOf200 / 2);
  const tenths = Math.round(pct * 10) / 10;
  const text = Number.isInteger(tenths) ? String(tenths) : tenths.toFixed(1);
  return `${text}%`;
}

/** The exam line a student sees. The percentage is the A3 still needed, and it is never under 50%. */
export function a3StillNeededLine(needed: number): string {
  return `You just need to get ${examPercentLabel(needed)} for your exam to pass!`;
}

/** A report-card part on the teacher ranking. A missing A1 or A3 stays blank on screen, not 0. */
export function rankingPartText(value: number | null, whenMissing: "pending" | "blank"): string {
  if (value == null) return whenMissing === "pending" ? "Not yet available" : "—";
  return displayMark(value);
}

const CLASS_LABEL_ORDER = ["3A", "3B", "3C", "3D", "3E"] as const;

/** Class label 3A through 3E, then class number. Any other label follows, in label order. */
export function compareClassRoster(a: { class_label?: string | null; class_number?: number | null; name?: string }, b: { class_label?: string | null; class_number?: number | null; name?: string }): number {
  const rank = (label: string | null | undefined) => {
    const index = CLASS_LABEL_ORDER.indexOf((label ?? "").trim() as (typeof CLASS_LABEL_ORDER)[number]);
    return index === -1 ? CLASS_LABEL_ORDER.length : index;
  };
  const byLabel = rank(a.class_label) - rank(b.class_label);
  if (byLabel !== 0) return byLabel;
  const labels = (a.class_label ?? "").localeCompare(b.class_label ?? "");
  if (labels !== 0) return labels;
  const byNumber = (a.class_number ?? 0) - (b.class_number ?? 0);
  if (byNumber !== 0) return byNumber;
  return (a.name ?? "").localeCompare(b.name ?? "");
}

/** Students see Mock. Daily performance stays on the teacher's own screens. */
export function studentCanSeePaper(kind: Kind): boolean {
  return kind !== "DAILY";
}

/** Places after 10th stay off the overall ranking list. A tie at 10th still shows. */
export function topOverallPlaces<T extends { rank: number }>(rows: readonly T[]): T[] {
  return rows.filter((row) => row.rank <= 10);
}

/** Teacher dashboard only. Every real student, lowest report-card mark first. A practice student is left out. */
export function teacherOverallOrder(
  students: readonly { id: string; name: string; class_label: string; class_number: number; practice?: boolean }[],
  marks: readonly { studentId: string; a1?: number | null; a2?: number | null; a3?: number | null; overall: number | null }[],
) {
  const byId = new Map(marks.map((mark) => [mark.studentId, mark]));
  return students.flatMap((student) => {
    if (student.practice) return [];
    const mark = byId.get(student.id);
    return [{
      studentId: student.id,
      name: student.name,
      classLabel: student.class_label,
      classNumber: student.class_number,
      a1: mark?.a1 ?? null,
      a2: mark?.a2 ?? null,
      a3: mark?.a3 ?? null,
      overall: mark?.overall ?? null,
    }];
  }).sort((a, b) => {
    if (a.overall == null && b.overall == null) return compareClassRoster({ class_label: a.classLabel, class_number: a.classNumber, name: a.name }, { class_label: b.classLabel, class_number: b.classNumber, name: b.name });
    if (a.overall == null) return 1;
    if (b.overall == null) return -1;
    return a.overall - b.overall || compareClassRoster({ class_label: a.classLabel, class_number: a.classNumber, name: a.name }, { class_label: b.classLabel, class_number: b.classNumber, name: b.name });
  });
}

export function computeWebsams(studentId: string, assessments: Assessment[], map: ScoreMap): Websams {
  const of = (k: Kind) => assessments.filter((a) => a.kind === k).sort((x, y) => x.position - y.position);
  const single = (k: Kind) => {
    const a = of(k)[0];
    return a ? entryPct(a, map.get(key(a.id, studentId))) : null;
  };
  const term = single("TERM");
  const a1 = typeof term === "number" ? term * 2 : null;
  const parts = {
    HW: componentPart(of("HW"), studentId, map),
    SQ: componentPart(of("SQ"), studentId, map),
    CQ: componentPart(of("CQ"), studentId, map),
    MOCK: componentPart(of("MOCK"), studentId, map),
    DAILY: componentPart(of("DAILY"), studentId, map),
  };
  const components = {
    HW: parts.HW.pct, SQ: parts.SQ.pct, CQ: parts.CQ.pct, MOCK: parts.MOCK.pct, DAILY: parts.DAILY.pct,
  };
  const weights = {
    HW: satWeight(CA_WEIGHTS.HW, parts.HW.sat, parts.HW.absent),
    SQ: satWeight(CA_WEIGHTS.SQ, parts.SQ.sat, parts.SQ.absent),
    CQ: satWeight(CA_WEIGHTS.CQ, parts.CQ.sat, parts.CQ.absent),
    MOCK: satWeight(CA_WEIGHTS.MOCK, parts.MOCK.sat, parts.MOCK.absent),
    DAILY: satWeight(CA_WEIGHTS.DAILY, parts.DAILY.sat, parts.DAILY.absent),
  };
  const a2 = computeA2(components, weights);
  const a3 = computeA3(single("FINAL1"), single("FINAL2"));
  return { a1, a2, a3, overall: computeOverall(a1, a2, a3), components };
}

export interface Placement { studentId: string; rank: number; pct: number }

/** Competition ranking; the 3rd-highest score is the cutoff (ties count); a pass also needs >= 50%. */
export function top3(values: { studentId: string; pct: number }[]): Placement[] {
  if (!values.length) return [];
  const sorted = [...values].sort((a, b) => b.pct - a.pct);
  const cutoff = sorted[Math.min(2, sorted.length - 1)]!.pct;
  return sorted
    .filter((v) => v.pct >= cutoff && v.pct >= 50)
    .map((v) => ({ studentId: v.studentId, pct: v.pct, rank: 1 + sorted.filter((o) => o.pct > v.pct).length }));
}

export function assessmentTop3(a: Assessment, students: Student[], map: ScoreMap): Placement[] {
  const vals: { studentId: string; pct: number }[] = [];
  for (const s of countedStudents(students)) {
    const p = entryPct(a, map.get(key(a.id, s.id)));
    if (typeof p === "number") vals.push({ studentId: s.id, pct: p });
  }
  return top3(vals);
}

export interface QuizAbsence { absent: number; sat: number; pct: number | null }

/** SQ and CQ only. An absence counts. A blank score, or no row, does not count at all. */
export function quizAbsence(assessments: Assessment[], studentId: string, map: ScoreMap): QuizAbsence {
  let absent = 0;
  let sat = 0;
  for (const a of assessments) {
    if (a.kind !== "SQ" && a.kind !== "CQ") continue;
    const s = map.get(key(a.id, studentId));
    if (!s || (!s.absent && s.score == null)) continue;
    if (s.absent) absent++;
    else sat++;
  }
  const counted = absent + sat;
  return { absent, sat, pct: counted === 0 ? null : (absent / counted) * 100 };
}

export interface Stats { n: number; mean: number | null; sd: number | null; low: number | null; high: number | null; fail: number; absent: number }
export function assessmentStats(a: Assessment, students: Student[], map: ScoreMap): Stats {
  const vals: number[] = [];
  let absent = 0;
  for (const s of countedStudents(students)) {
    const p = entryPct(a, map.get(key(a.id, s.id)));
    if (p === "ABS") absent++;
    else if (typeof p === "number") vals.push(p);
  }
  const mean = avg(vals);
  const sd = mean == null ? null : Math.sqrt(vals.reduce((p, v) => p + (v - mean) ** 2, 0) / vals.length);
  const low = vals.length === 0 ? null : Math.min(...vals);
  const high = vals.length === 0 ? null : Math.max(...vals);
  return { n: vals.length, mean, sd, low, high, fail: vals.filter((v) => v < 50).length, absent };
}

/** Honors quizzes leaderboard only. A chapter-quiz top-three place counts for 3 and a section-quiz place for 2. The dashboard ranking uses the report-card overall instead. */
export const HONORS_CQ_WEIGHT = 3;
export const HONORS_SQ_WEIGHT = 2;

export function honorsWeight(cq: number, sq: number) {
  return cq * HONORS_CQ_WEIGHT + sq * HONORS_SQ_WEIGHT;
}

/** Rank students by weighted top-three places. Chapter quizzes weigh more than section quizzes. A section place is every paper stored as SQ, and JFQ papers are stored as SQ. The title is not read. */
export function leaderboard(assessments: Assessment[], students: Student[], map: ScoreMap) {
  const counts = new Map<string, { sq: number; cq: number }>();
  for (const s of students) counts.set(s.id, { sq: 0, cq: 0 });
  for (const a of assessments) {
    if (a.kind !== "SQ" && a.kind !== "CQ") continue;
    for (const p of assessmentTop3(a, students, map)) {
      const c = counts.get(p.studentId);
      if (c) c[a.kind === "SQ" ? "sq" : "cq"]++;
    }
  }
  const rows = [...counts.entries()]
    .map(([studentId, c]) => ({ studentId, sq: c.sq, cq: c.cq, total: c.sq + c.cq, weight: honorsWeight(c.cq, c.sq) }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.weight - a.weight || b.cq - a.cq || a.studentId.localeCompare(b.studentId));
  return rows.map((r) => ({ ...r, rank: 1 + rows.filter((o) => o.weight > r.weight).length }));
}

export function homeworkACount(assessments: Assessment[], studentId: string, map: ScoreMap, practice = false): number {
  if (practice) return 0;
  return assessments.filter((a) => {
    const g = a.kind === "HW" ? map.get(key(a.id, studentId))?.grade : null;
    return g === "A" || g === "A-";
  }).length;
}

/** Change between the last two chapter quizzes; best is the largest gain. */
export function bestImprovement(assessments: Assessment[], students: Student[], map: ScoreMap) {
  const cqs = assessments.filter((a) => a.kind === "CQ").sort((x, y) => x.position - y.position);
  const prev = cqs[cqs.length - 2], last = cqs[cqs.length - 1];
  if (!prev || !last) return { prev: null, last: null, rows: [] as { studentId: string; from: number; to: number; delta: number }[] };
  const rows: { studentId: string; from: number; to: number; delta: number }[] = [];
  for (const s of countedStudents(students)) {
    const a = entryPct(prev, map.get(key(prev.id, s.id)));
    const b = entryPct(last, map.get(key(last.id, s.id)));
    if (typeof a === "number" && typeof b === "number") rows.push({ studentId: s.id, from: a, to: b, delta: b - a });
  }
  rows.sort((x, y) => y.delta - x.delta);
  return { prev: prev.title, last: last.title, rows };
}

export interface RequizItem { assessmentId: string; title: string; kind: Kind; studentId: string; pct: number | "ABS"; done: boolean }
const NOT_REQUIZ = ["jfq", "post term test follow up quiz", "post exam follow up quiz"];

/** JFQ and the post-test follow-up quizzes are not re-quiz papers. */
export function isRequizPaper(title: string): boolean {
  const name = title.trim().toLowerCase();
  return !NOT_REQUIZ.some((phrase) => name.includes(phrase));
}

/** Form 1–6 from a class name such as S4A or S1M1. */
export function formLevel(className: string): number | null {
  const match = className.trim().toUpperCase().match(/^S([1-6])/);
  return match ? Number(match[1]) : null;
}

/** S1 and S2 never show Paper 2. Any other class shows it only when it was created with Paper 2. */
export function showsPaper2(className: string, paper2: boolean): boolean {
  const level = formLevel(className);
  if (level === 1 || level === 2) return false;
  return paper2;
}

export function requizItems(assessments: Assessment[], students: Student[], map: ScoreMap): RequizItem[] {
  const out: RequizItem[] = [];
  for (const a of [...assessments].sort((x, y) => x.position - y.position)) {
    if ((a.kind !== "SQ" && a.kind !== "CQ") || !isRequizPaper(a.title)) continue;
    for (const s of students) {
      const sc = map.get(key(a.id, s.id));
      const p = entryPct(a, sc);
      if (p === "ABS" || (typeof p === "number" && p < 50))
        out.push({ assessmentId: a.id, title: a.title, kind: a.kind, studentId: s.id, pct: p, done: !!sc?.requiz_done });
    }
  }
  return out;
}

export function requizAddress(studentNumber: string): string | null {
  const number = studentNumber.trim();
  if (number.toLowerCase() === "math") return "math@hlc.edu.hk";
  if (!/^(?:HLC\d+|\d+)$/i.test(number)) return null;
  return `${number}@hlc.edu.hk`;
}

export const REQUIZ_SUBJECT = "Re-quiz today after school";

export function requizNameList(titles: string[]) {
  const names = titles.map((title) => title.trim()).filter(Boolean);
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function requizMessage(name: string, titles: string[]) {
  const student = name.replace(/[\r\n]+/g, " ").trim() || "student";
  return {
    subject: REQUIZ_SUBJECT,
    text: withGradingSiteLink(`Dear ${student},\n\nPlease come find me after school for a re-quiz on ${requizNameList(titles)}.\n\nBest regards,\nMr. Yeung`),
  };
}

export const SCHOOL_DOMAIN = "hlc.edu.hk";
/** Addresses allowed to hold the teacher role. Signup cannot grant that role. */
export const TEACHER_EMAILS = ["chyeung@hlc.edu.hk"] as const;
export const TEACHER_EMAIL = TEACHER_EMAILS[0];

/** One email per selected student. Several papers are named in that same letter. */
export function requizOutbound(
  pairs: { assessmentId: string; studentId: string }[],
  items: RequizItem[],
  students: { id: string; name: string; student_number: string }[],
) {
  const allowed = new Map(items.map((row) => [`${row.assessmentId}:${row.studentId}`, row]));
  const seen = new Set<string>();
  const groups = new Map<string, { to: string; name: string; titles: string[]; keys: string[] }>();
  for (const pair of pairs) {
    const key = `${pair.assessmentId}:${pair.studentId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const row = allowed.get(key);
    const student = students.find((item) => item.id === pair.studentId);
    const to = student ? requizAddress(student.student_number) : null;
    if (!row || !student || !to || !isRequizPaper(row.title)) continue;
    const group = groups.get(student.id) ?? { to, name: student.name, titles: [], keys: [] };
    group.titles.push(row.title);
    group.keys.push(key);
    groups.set(student.id, group);
  }
  return [...groups.values()].map((group) => ({
    to: group.to,
    name: group.name,
    titles: group.titles,
    keys: group.keys,
    from: TEACHER_EMAIL,
    ...requizMessage(group.name, group.titles),
  }));
}

export function requizSelectionCovered(
  messages: { keys: string[] }[],
  pairs: { assessmentId: string; studentId: string }[],
) {
  const want = [...new Set(pairs.map((pair) => `${pair.assessmentId}:${pair.studentId}`))];
  const got = messages.flatMap((message) => message.keys);
  return got.length === want.length && got.every((key) => want.includes(key));
}

const STUDENT_LOCAL = /^(?:hlc\d+|\d+)$/;
const PRACTICE_STUDENT_EMAIL = "math@hlc.edu.hk";

export type SchoolEmail =
  | { kind: "teacher"; email: string }
  | { kind: "student"; email: string; studentNumber: string }
  | { kind: "none" };

/** School-domain shape only. A teacher address is not a student, and other domains are nobody. */
export function parseSchoolEmail(email: string | null | undefined): SchoolEmail {
  const e = (email ?? "").trim().toLowerCase();
  const at = e.indexOf("@");
  if (at <= 0 || at !== e.lastIndexOf("@")) return { kind: "none" };
  const local = e.slice(0, at);
  const domain = e.slice(at + 1);
  if (domain !== SCHOOL_DOMAIN) return { kind: "none" };
  if ((TEACHER_EMAILS as readonly string[]).includes(e)) return { kind: "teacher", email: e };
  if (e === PRACTICE_STUDENT_EMAIL) return { kind: "student", email: e, studentNumber: "math" };
  if (!STUDENT_LOCAL.test(local)) return { kind: "none" };
  return { kind: "student", email: e, studentNumber: local };
}

export function identityFromEmail(email: string | null | undefined) {
  const parsed = parseSchoolEmail(email);
  if (parsed.kind === "student") return { role: "student" as const, studentNumber: parsed.studentNumber };
  return { role: "none" as const, studentNumber: null };
}

export function schoolEmailForStudent(studentNumber: string): string | null {
  const number = studentNumber.trim().toLowerCase();
  if (number === "math") return PRACTICE_STUDENT_EMAIL;
  if (!STUDENT_LOCAL.test(number)) return null;
  return `${number}@${SCHOOL_DOMAIN}`;
}

/** The signed-in address must be this roster row's own school address. */
export function rosterRowMatchesSession(studentNumber: string, sessionEmail: string): boolean {
  const school = schoolEmailForStudent(studentNumber);
  return school != null && school === sessionEmail.trim().toLowerCase();
}

export function signedInWithGoogle(user: {
  app_metadata?: object | null;
  identities?: { provider?: string }[] | null;
} | null | undefined): boolean {
  const meta = user?.app_metadata;
  if (meta && "provider" in meta && meta.provider === "google") return true;
  if (meta && "providers" in meta && Array.isArray(meta.providers) && meta.providers.includes("google")) return true;
  return (user?.identities ?? []).some((identity) => identity.provider === "google");
}

export function portalRole(
  email: string | null | undefined,
  auth: { appRole?: unknown; emailVerified?: unknown; google?: boolean },
) {
  const none = { role: "none" as const, studentNumber: null };
  if (auth.emailVerified !== true) return none;
  const parsed = parseSchoolEmail(email);
  if (parsed.kind === "teacher") {
    if (auth.appRole !== "teacher" && auth.google !== true) return none;
    return { role: "teacher" as const, studentNumber: null };
  }
  if (parsed.kind === "student") return { role: "student" as const, studentNumber: parsed.studentNumber };
  return none;
}

function roleClaim(meta: object | null | undefined): unknown {
  if (!meta || !("role" in meta)) return undefined;
  return meta.role;
}

export function portalRoleFromUser(user: {
  email?: string | null;
  email_confirmed_at?: string | null;
  app_metadata?: object | null;
  identities?: { provider?: string }[] | null;
} | null | undefined) {
  return portalRole(user?.email, {
    appRole: roleClaim(user?.app_metadata),
    emailVerified: Boolean(user?.email_confirmed_at),
    google: signedInWithGoogle(user),
  });
}

function rosterFields(line: string): { student_number: string; class_label: string; class_number: number; name: string } | null {
  const trimmed = line.trim();
  const spaced = trimmed.match(/^(\S+)\s+(\d*[A-Za-z][A-Za-z0-9]*?)(\d+)\s+(.+)$/);
  if (spaced && !trimmed.includes("\t") && !trimmed.includes(",")) {
    const classNumber = Number(spaced[3]);
    if (!Number.isInteger(classNumber)) return null;
    return { student_number: spaced[1]!, class_label: spaced[2]!, class_number: classNumber, name: spaced[4]!.trim() };
  }
  const parts = trimmed.split(/\t|,/).map((p) => p.trim());
  const [num, cls, cno, ...rest] = parts;
  const name = rest.join(" ").trim();
  const n = Number(cno);
  if (!num || !cls || !Number.isInteger(n) || !name) return null;
  return { student_number: num, class_label: cls, class_number: n, name };
}

/** Parse pasted roster lines: student number, class, class number, name. */
export function parseRoster(text: string) {
  const rows: { student_number: string; class_label: string; class_number: number; name: string }[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const row = rosterFields(line);
    if (!row) {
      if (i === 0 && !/^\d/.test(line.trim()) && !/^hlc/i.test(line.trim())) return;
      errors.push(`Line ${i + 1}: "${line.trim()}"`);
      return;
    }
    rows.push(row);
  });
  return { rows, errors };
}
