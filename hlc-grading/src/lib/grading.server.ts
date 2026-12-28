import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  type Assessment, type Kind, type Score, type ScoreMap, type Student, assessmentStats, assessmentTop3, bestImprovement,
  buildScoreMap, compareClassRoster, computeWebsams, continuousStanding, entryPct, homeworkACount, isTestKind, key, leaderboard, overallLeaderboard, quizAbsence, requizItems, showsPaper2, studentCanSeePaper, topOverallPlaces,
} from "./scoring";

type Client = SupabaseClient<Database>;

export async function loadClass(db: Client, classId: string) {
  const [c, st, as] = await Promise.all([
    db.from("classes").select("id,name,term,paper2").eq("id", classId).maybeSingle(),
    db.from("students").select("id,student_number,class_label,class_number,name,practice,last_seen_at").eq("class_id", classId).order("class_number"),
    db.from("assessments").select("id,kind,title,total,position,given_on,correction_due").eq("class_id", classId).order("given_on", { ascending: true, nullsFirst: false }).order("position"),
  ]);
  if (c.error || st.error || as.error) throw new Error("Could not load class data");
  if (!c.data) return null;
  const assessments: Assessment[] = (as.data ?? [])
    .map((a) => ({ id: a.id, kind: a.kind as Kind, title: a.title, total: a.total == null ? null : Number(a.total), position: a.position, givenOn: a.given_on, correctionDue: a.correction_due }))
    .filter((a) => a.kind !== "FINAL2" || showsPaper2(c.data!.name, c.data!.paper2));
  const students: Student[] = (st.data ?? []).map((s) => ({
    id: s.id,
    student_number: s.student_number,
    class_label: s.class_label ?? "",
    class_number: s.class_number ?? 0,
    name: s.name,
    practice: s.practice,
    last_seen_at: s.last_seen_at,
  }));
  const ids = assessments.map((a) => a.id);
  const scores: Score[] = [];
  if (ids.length) {
    for (let from = 0; ; from += 1000) {
      const r = await db.from("scores").select("assessment_id,student_id,grade,score,absent,requiz_done").in("assessment_id", ids).range(from, from + 999);
      if (r.error) throw new Error("Could not load scores");
      scores.push(...r.data.map((s) => ({ ...s, score: s.score == null ? null : Number(s.score) })));
      if (r.data.length < 1000) break;
    }
  }
  return { cls: c.data, students, assessments, map: buildScoreMap(scores) };
}
type Loaded = NonNullable<Awaited<ReturnType<typeof loadClass>>>;

export interface PaperStat {
  assessmentId: string;
  mean: number | null;
  sd: number | null;
  low: number | null;
  high: number | null;
  n: number;
  fail: number;
  absent: number;
}

function byDate(a: Assessment, b: Assessment) {
  const da = a.givenOn ?? "9999-12-31";
  const db = b.givenOn ?? "9999-12-31";
  if (da !== db) return da < db ? -1 : 1;
  return a.position - b.position;
}

function paperRows(assessments: Assessment[], studentId: string, map: ScoreMap, stats: Map<string, PaperStat>) {
  return assessments.filter((a) => studentCanSeePaper(a.kind) && (a.kind === "HW" || isTestKind(a.kind))).sort(byDate).map((a) => {
    const sc = map.get(key(a.id, studentId));
    const st = stats.get(a.id) ?? { assessmentId: a.id, mean: null, sd: null, low: null, high: null, n: 0, fail: 0, absent: 0 };
    return {
      id: a.id,
      title: a.title,
      kind: a.kind,
      givenOn: a.givenOn ?? null,
      total: a.total,
      grade: sc?.grade ?? null,
      score: sc && !sc.absent ? sc.score : null,
      absent: !!sc?.absent,
      pct: entryPct(a, sc),
      average: st.mean,
      stats: { n: st.n, mean: st.mean, sd: st.sd, low: st.low, high: st.high, fail: st.fail, absent: st.absent },
    };
  });
}

export function buildTeacherView(d: Loaded) {
  const { cls, assessments, map } = d;
  const students = [...d.students].sort(compareClassRoster);
  const name = (id: string) => students.find((s) => s.id === id)?.name ?? "";
  const quizBlock = (k: Kind) =>
    assessments.filter((a) => a.kind === k).map((a) => ({
      id: a.id, title: a.title, kind: a.kind, total: a.total,
      stats: assessmentStats(a, students, map),
      top3: assessmentTop3(a, students, map).map((p) => ({ ...p, name: name(p.studentId) })),
      marks: Object.fromEntries(students.map((s) => [s.id, entryPct(a, map.get(key(a.id, s.id)))])),
    }));
  const board = leaderboard(assessments, students, map);
  return {
    role: "teacher" as const,
    cls,
    students,
    websams: students.map((s) => ({ studentId: s.id, ...computeWebsams(s.id, assessments, map) })),
    improvement: (() => { const b = bestImprovement(assessments, students, map); return { ...b, rows: b.rows.map((r) => ({ ...r, name: name(r.studentId) })) }; })(),
    sq: quizBlock("SQ"),
    cq: quizBlock("CQ"),
    major: (["TERM", "MOCK", "FINAL1", "FINAL2"] as Kind[]).flatMap((k) => assessments.filter((a) => a.kind === k))
      .map((a) => ({ id: a.id, title: a.title, kind: a.kind, total: a.total, stats: assessmentStats(a, students, map) })),
    board: board.map((r) => ({ ...r, name: name(r.studentId) })),
    cards: students.map((s) => {
      const b = board.find((r) => r.studentId === s.id);
      return { studentId: s.id, name: s.name, hwA: homeworkACount(assessments, s.id, map, s.practice), sq: b?.sq ?? 0, cq: b?.cq ?? 0 };
    }),
    absence: students.map((s) => ({
      studentId: s.id, name: s.name, classLabel: s.class_label, classNumber: s.class_number, lastSeenAt: s.last_seen_at ?? null, ...quizAbsence(assessments, s.id, map),
      continuous: continuousStanding(s.id, assessments, map),
    })),
    requiz: requizItems(assessments, students, map).map((r) => {
      const student = students.find((s) => s.id === r.studentId);
      return { ...r, name: student?.name ?? "", classNumber: student?.class_number ?? 0, studentNumber: student?.student_number ?? "" };
    }),
  };
}

function studentRequiz(assessments: Assessment[], me: Student, map: ScoreMap) {
  return requizItems(assessments, [me], map).map((r) => ({ title: r.title, kind: r.kind, pct: r.pct, done: r.done }));
}

/** Student-safe view from a full class. Used when the teacher previews a student. */
export function buildStudentView(d: Loaded, studentId: string, classes: { id: string; label: string }[]) {
  const { cls, students, assessments, map } = d;
  const me = students.find((s) => s.id === studentId);
  if (!me) throw new Error("Student not found");
  const name = (id: string) => students.find((s) => s.id === id)?.name ?? "";
  const tops = (k: Kind) => assessments.filter((a) => a.kind === k).map((a) => ({
    id: a.id, title: a.title, kind: a.kind,
    mine: entryPct(a, map.get(key(a.id, me.id))),
    top3: assessmentTop3(a, students, map).map((p) => ({ rank: p.rank, name: name(p.studentId), isMe: p.studentId === me.id, studentNumber: numberOf(students, p.studentId) })),
  }));
  const board = leaderboard(assessments, students, map);
  const standing = overallLeaderboard(students, assessments, map);
  const mine = board.find((r) => r.studentId === me.id);
  const stats = new Map(assessments.filter((a) => a.kind === "HW" || isTestKind(a.kind)).map((a) => {
    const s = assessmentStats(a, students, map);
    return [a.id, { assessmentId: a.id, ...s }] as const;
  }));
  return {
    role: "student" as const,
    cls, classes,
    me: { name: me.name, class_label: me.class_label, class_number: me.class_number, student_number: me.student_number },
    websams: computeWebsams(me.id, assessments, map),
    sq: tops("SQ"),
    cq: tops("CQ"),
    papers: paperRows(assessments, me.id, map, stats),
    board: board.filter((r) => r.rank <= 3).map((r) => ({ rank: r.rank, name: name(r.studentId), total: r.total, sq: r.sq, cq: r.cq, isMe: r.studentId === me.id, studentNumber: numberOf(students, r.studentId) })),
    overallBoard: topOverallPlaces(standing).map((r) => ({ rank: r.rank, name: r.name, isMe: r.studentId === me.id, studentNumber: numberOf(students, r.studentId) })),
    card: { hwA: homeworkACount(assessments, me.id, map, me.practice), sq: mine?.sq ?? 0, cq: mine?.cq ?? 0, rank: standing.find((r) => r.studentId === me.id)?.rank ?? null },
    requiz: studentRequiz(assessments, me, map),
  };
}

export interface NameHighlight {
  top3: { assessmentId: string; rank: number; name: string; isMe: boolean; studentNumber: string | null }[];
  board: { rank: number; name: string; total: number; sq: number; cq: number; isMe: boolean; studentNumber: string | null }[];
  overallBoard: { rank: number; name: string; isMe: boolean; studentNumber: string | null }[];
  card: { sq: number; cq: number; rank: number | null };
}

function listedNumber(row: { [key: string]: Json | undefined }): string | null {
  const value = field(row, "studentNumber");
  return typeof value === "string" && value ? value : null;
}

/** Student numbers whose portraits may appear: honors top 3, each quiz card's names, and overall 10th or better, including a tie at 10th. */
export function listedPortraitNumbers(highlights: NameHighlight): string[] {
  const numbers = new Set<string>();
  for (const row of highlights.top3) {
    if (row.studentNumber) numbers.add(row.studentNumber);
  }
  for (const row of highlights.board) {
    if (row.rank <= 3 && row.studentNumber) numbers.add(row.studentNumber);
  }
  for (const row of topOverallPlaces(highlights.overallBoard)) {
    if (row.studentNumber) numbers.add(row.studentNumber);
  }
  return [...numbers];
}

function numberOf(students: { id: string; student_number: string }[], studentId: string): string | null {
  return students.find((student) => student.id === studentId)?.student_number ?? null;
}

function field(row: { [key: string]: Json | undefined }, name: string): Json | undefined {
  return row[name];
}

export function parseHighlight(value: Json): NameHighlight {
  const raw = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as { [key: string]: Json | undefined };
  const list = (keyName: string) => {
    const item = raw[keyName];
    return (Array.isArray(item) ? item : []) as { [key: string]: Json | undefined }[];
  };
  const card = (raw["card"] && typeof raw["card"] === "object" && !Array.isArray(raw["card"]) ? raw["card"] : {}) as { [key: string]: Json | undefined };
  const rank = field(card, "rank");
  return {
    top3: list("top3").map((p) => ({
      assessmentId: String(field(p, "assessmentId") ?? ""),
      rank: Number(field(p, "rank")),
      name: String(field(p, "name") ?? ""),
      isMe: field(p, "isMe") === true,
      studentNumber: listedNumber(p),
    })),
    board: list("board").map((p) => ({
      rank: Number(field(p, "rank")),
      name: String(field(p, "name") ?? ""),
      total: Number(field(p, "total")),
      sq: Number(field(p, "sq") ?? 0),
      cq: Number(field(p, "cq") ?? 0),
      isMe: field(p, "isMe") === true,
      studentNumber: listedNumber(p),
    })),
    overallBoard: list("overallBoard").map((p) => ({
      rank: Number(field(p, "rank")),
      name: String(field(p, "name") ?? ""),
      isMe: field(p, "isMe") === true,
      studentNumber: Number(field(p, "rank")) <= 10 ? listedNumber(p) : null,
    })),
    card: {
      sq: Number(field(card, "sq") ?? 0),
      cq: Number(field(card, "cq") ?? 0),
      rank: rank == null ? null : Number(rank),
    },
  };
}

/** Own marks from the caller's rows, plus names (never scores) from quiz_highlights. */
export function parsePaperStats(value: Json): PaperStat[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const row = (item && typeof item === "object" && !Array.isArray(item) ? item : {}) as { [key: string]: Json | undefined };
    const num = (name: string) => {
      const raw = field(row, name);
      if (raw == null) return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    };
    return {
      assessmentId: String(field(row, "assessmentId") ?? ""),
      mean: num("mean"),
      sd: num("sd"),
      low: num("low"),
      high: num("high"),
      n: Number(field(row, "n") ?? 0),
      fail: Number(field(row, "fail") ?? 0),
      absent: Number(field(row, "absent") ?? 0),
    };
  });
}

export function buildStudentViewSafe(d: Loaded, studentId: string, classes: { id: string; label: string }[], highlights: NameHighlight, stats: PaperStat[]) {
  const { cls, students, assessments, map } = d;
  const me = students.find((s) => s.id === studentId);
  if (!me) throw new Error("Student not found");
  const tops = (k: Kind) => assessments.filter((a) => a.kind === k).map((a) => ({
    id: a.id, title: a.title, kind: a.kind,
    mine: entryPct(a, map.get(key(a.id, me.id))),
    top3: highlights.top3.filter((p) => p.assessmentId === a.id).map((p) => ({ rank: p.rank, name: p.name, isMe: p.isMe, studentNumber: p.studentNumber })),
  }));
  return {
    role: "student" as const,
    cls, classes,
    me: { name: me.name, class_label: me.class_label, class_number: me.class_number, student_number: me.student_number },
    websams: computeWebsams(me.id, assessments, map),
    sq: tops("SQ"),
    cq: tops("CQ"),
    papers: paperRows(assessments, me.id, map, new Map(stats.map((s) => [s.assessmentId, s]))),
    board: highlights.board.filter((r) => r.rank <= 3),
    overallBoard: topOverallPlaces(highlights.overallBoard),
    card: { hwA: homeworkACount(assessments, me.id, map, me.practice), sq: highlights.card.sq, cq: highlights.card.cq, rank: highlights.card.rank },
    requiz: studentRequiz(assessments, me, map),
  };
}
