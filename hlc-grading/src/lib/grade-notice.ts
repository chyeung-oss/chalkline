import { requizAddress, TEACHER_EMAIL, type Kind } from "./scoring";
import { withGradingSiteLink } from "./site-link";

export type GradeNoticeKind = "created" | "graded" | "changed";

export type GradeNoticeStudent = {
  id: string;
  name: string;
  student_number: string;
  practice?: boolean;
};

export type GradeNoticeClass = {
  name: string;
  term: string;
};

export type GradeNoticeScore = {
  student_id: string;
  grade: string | null;
  score: number | null;
  absent: boolean;
};

export type PreparedGradeNotice = {
  studentId: string;
  to: string;
  name: string;
  title: string;
  kind: GradeNoticeKind;
  from: string;
  subject: string;
  text: string;
};

/** Daily performance and classwork stay out of these letters. Homework, quizzes, and exams are included. */
export function isGradeNoticePaper(kind: Kind): boolean {
  return kind !== "DAILY";
}

/** Trial T1 treats student number math as a normal class-mail student. Other classes keep math out. */
export function isTrialT1Class(cls: { name?: string | null; term?: string | null } | null | undefined): boolean {
  return (cls?.name ?? "").trim().toUpperCase() === "TRIAL" && (cls?.term ?? "").trim().toUpperCase() === "T1";
}

/** Class assignment letters go to roster students with a school address. Math is included only on Trial T1. Other practice rows stay out. */
export function classMailStudents<T extends GradeNoticeStudent>(students: readonly T[], cls?: GradeNoticeClass | null): T[] {
  const trial = isTrialT1Class(cls);
  return students.filter((student) => {
    if (student.student_number.trim().toLowerCase() === "math") return trial;
    return !student.practice;
  });
}

/** Waiting class letters may go to math only when the class is Trial T1. */
export function classMailRecipientAllowed(recipient: string, cls?: GradeNoticeClass | null): boolean {
  return recipient.trim().toLowerCase() !== "math@hlc.edu.hk" || isTrialT1Class(cls);
}

function cleanName(name: string) {
  return name.replace(/[\r\n]+/g, " ").trim() || "student";
}

function cleanTitle(title: string) {
  return title.replace(/[\r\n]+/g, " ").trim() || "this paper";
}

export function gradeNoticeMark(kind: Kind, score: GradeNoticeScore | undefined): string {
  if (!score) return "not entered";
  if (kind === "HW") return score.grade?.trim() || "not entered";
  if (score.absent) return "ABS";
  if (score.score == null) return "not entered";
  return String(score.score);
}

function entered(kind: Kind, score: GradeNoticeScore | undefined): boolean {
  if (!score) return false;
  if (kind === "HW") return !!score.grade;
  return score.absent || score.score != null;
}

function sameMark(kind: Kind, before: GradeNoticeScore | undefined, after: GradeNoticeScore | undefined): boolean {
  return gradeNoticeMark(kind, before) === gradeNoticeMark(kind, after) && entered(kind, before) === entered(kind, after);
}

export function gradeNoticeMessage(kind: GradeNoticeKind, name: string, title: string, mark?: string) {
  const student = cleanName(name);
  const paper = cleanTitle(title);
  if (kind === "created") {
    return {
      subject: `Assignment created: ${paper}`,
      text: withGradingSiteLink(`Dear ${student},\n\n${paper} has been created. You can open the grading portal to see it.\n\nBest regards,\nMr. Yeung`),
    };
  }
  if (kind === "graded") {
    const shown = (mark ?? "").trim() || "not entered";
    return {
      subject: `Assignment graded: ${paper}`,
      text: withGradingSiteLink(`Dear ${student},\n\n${paper} has been graded. Your mark is ${shown}.\n\nBest regards,\nMr. Yeung`),
    };
  }
  const shown = (mark ?? "").trim() || "not entered";
  return {
    subject: `Score changed: ${paper}`,
    text: withGradingSiteLink(`Dear ${student},\n\nYour score for ${paper} has been changed. Your mark is now ${shown}.\n\nBest regards,\nMr. Yeung`),
  };
}

function noticeFor(student: GradeNoticeStudent, title: string, kind: GradeNoticeKind, mark?: string): PreparedGradeNotice | null {
  const to = requizAddress(student.student_number);
  if (!to) return null;
  return {
    studentId: student.id,
    to,
    name: student.name,
    title: cleanTitle(title),
    kind,
    from: TEACHER_EMAIL,
    ...gradeNoticeMessage(kind, student.name, title, mark),
  };
}

export function createdGradeNotices(paper: { kind: Kind; title: string }, students: readonly GradeNoticeStudent[], cls?: GradeNoticeClass | null): PreparedGradeNotice[] {
  if (!isGradeNoticePaper(paper.kind)) return [];
  return classMailStudents(students, cls).flatMap((student) => {
    const notice = noticeFor(student, paper.title, "created");
    return notice ? [notice] : [];
  });
}

export function savedGradeNotices(
  paper: { kind: Kind; title: string },
  students: readonly GradeNoticeStudent[],
  previous: readonly GradeNoticeScore[],
  next: readonly GradeNoticeScore[],
  cls?: GradeNoticeClass | null,
): PreparedGradeNotice[] {
  if (!isGradeNoticePaper(paper.kind)) return [];
  const before = new Map(previous.map((row) => [row.student_id, row]));
  const after = new Map(next.map((row) => [row.student_id, row]));
  return classMailStudents(students, cls).flatMap((student) => {
    const oldScore = before.get(student.id);
    const newScore = after.get(student.id);
    if (!entered(paper.kind, newScore) || sameMark(paper.kind, oldScore, newScore)) return [];
    const kind: GradeNoticeKind = entered(paper.kind, oldScore) ? "changed" : "graded";
    const notice = noticeFor(student, paper.title, kind, gradeNoticeMark(paper.kind, newScore));
    return notice ? [notice] : [];
  });
}
