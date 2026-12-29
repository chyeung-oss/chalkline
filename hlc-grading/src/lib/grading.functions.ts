import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { combinePages, CORRECTION_EXCUSED, CORRECTION_SUBMITTED, correctionOutcome, correctionPaperStatus, correctionStudentLine, groupDetention, hesTeacherLine, hongKongToday, inspectCorrectionBytes, photoFromVerdict, reviewMark, smallCorrectionPreview, storedMark, type HesReason, type PhotoCheck, type ReviewMark } from "./correction";
import { buildStudentView, buildStudentViewSafe, buildTeacherView, listedPortraitNumbers, loadClass, parseHighlight, parsePaperStats } from "./grading.server";
import { classMailRecipientAllowed, createdGradeNotices, savedGradeNotices, type GradeNoticeClass, type PreparedGradeNotice } from "./grade-notice";
import { deliverGradeMail, deliverRequizMail } from "./google-auth";
import { canReplacePortrait, portraitSaveImage } from "./portrait-gate";
import { fitPortraitJpeg, portraitFilePath, portraitThumbPath } from "./portrait";
import { GRADES, KINDS, compareClassRoster, computeWebsams, enteredMark, isRequizPaper, isTestKind, key, parseRoster, portalRole, requizItems, requizOutbound, requizSelectionCovered, rosterRowMatchesSession, scoreSheetWarning, showsPaper2, type Kind } from "./scoring";

type Caller = { email: string; appRole: unknown; emailVerified: boolean; google: boolean };

function who(caller: Caller) {
  return portalRole(caller.email, { appRole: caller.appRole, emailVerified: caller.emailVerified, google: caller.google });
}
function mustTeach(caller: Caller) {
  if (who(caller).role !== "teacher") throw new Error("Only the teacher can do this.");
}
const classLabel = (c: { name: string; term: string }) => `${c.name} ${c.term}`;

const STARTER: { kind: Kind; title: string }[] = [
  { kind: "HW", title: "Homework 1" },
  { kind: "SQ", title: "Section quiz 1" },
  { kind: "CQ", title: "Chapter quiz 1" },
  { kind: "DAILY", title: "Daily performance" },
  { kind: "TERM", title: "Term test" },
  { kind: "MOCK", title: "Mock exam" },
  { kind: "FINAL1", title: "Final exam paper 1" },
  { kind: "FINAL2", title: "Final exam paper 2" },
];

export const listClasses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    mustTeach(context);
    const { data, error } = await context.supabase.from("classes").select("id,name,term,created_at").order("created_at", { ascending: false });
    if (error) throw new Error("Could not load classes");
    return data.map((c) => ({ id: c.id, name: c.name, term: c.term, label: classLabel(c) }));
  });

export const getPrintMarks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classIds: z.array(z.string().uuid()).min(1).max(20) }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const classes = [];
    for (const classId of [...new Set(data.classIds)]) {
      const loaded = await loadClass(context.supabase, classId);
      if (!loaded) continue;
      const students = [...loaded.students].sort((a, b) => a.class_number - b.class_number || a.name.localeCompare(b.name));
      classes.push({
        name: loaded.cls.name,
        term: loaded.cls.term,
        paperTitles: loaded.assessments.map((paper) => paper.title),
        students: students.map((student) => {
          const mark = computeWebsams(student.id, loaded.assessments, loaded.map);
          return {
            name: student.name,
            className: loaded.cls.name,
            classNumber: student.class_number,
            a1: mark.a1,
            a2: mark.a2,
            a3: mark.a3,
            papers: loaded.assessments.map((paper) => enteredMark(paper.kind, loaded.map.get(key(paper.id, student.id)))),
          };
        }),
      });
    }
    return classes;
  });

const emptyPortrait = { image: null as string | null, status: "ready" as const, updatedAt: null as string | null };

async function portraitForNumber(supabase: SupabaseClient<Database>, studentNumber: string) {
  const variants = [...new Set([studentNumber, studentNumber.toLowerCase(), studentNumber.toUpperCase()])];
  const row = await supabase.from("portraits").select("storage_path,status,updated_at,student_number").in("student_number", variants).limit(1).maybeSingle();
  if (row.error || !row.data) return emptyPortrait;
  if (row.data.status === "pending") return { image: null, status: "pending" as const, updatedAt: row.data.updated_at };
  const file = await supabase.storage.from("portraits").download(row.data.storage_path, { cacheNonce: row.data.updated_at }, { cache: "no-store" });
  if (file.error || !file.data) return { image: null, status: "ready" as const, updatedAt: row.data.updated_at };
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  return { image: Buffer.from(bytes).toString("base64"), status: "ready" as const, updatedAt: row.data.updated_at };
}

/** The signed-in student's own cartoon. No student id is accepted, so nobody else's picture can be asked for. */
export const getPortrait = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const id = who(context);
    if (id.role !== "student" || !id.studentNumber) return emptyPortrait;
    return portraitForNumber(context.supabase, id.studentNumber);
  });

/** The previewed student's picture, for the teacher student view. A pending photo stays hidden. */
export const getPreviewPortrait = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ studentNumber: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    return portraitForNumber(context.supabase, data.studentNumber);
  });

async function listedPortraitRows(context: { supabase: Parameters<typeof loadClass>[0]; role: string }, classId: string) {
  if (context.role !== "teacher" && context.role !== "student") return [];
  let wanted: string[] = [];
  if (context.role === "teacher") {
    const students = await context.supabase.from("students").select("student_number").eq("class_id", classId);
    if (students.error || !students.data) return [];
    wanted = students.data.map((row) => row.student_number).filter((number) => number);
  } else {
    const highlights = await context.supabase.rpc("quiz_highlights", { p_class_id: classId });
    if (highlights.error || highlights.data == null) return [];
    wanted = listedPortraitNumbers(parseHighlight(highlights.data));
  }
  if (!wanted.length) return [];
  const variants = [...new Set(wanted.flatMap((number) => [number, number.toLowerCase(), number.toUpperCase()]))];
  const rows = await context.supabase.from("portraits").select("student_number,status,updated_at").in("student_number", variants);
  if (rows.error || !rows.data) return [];
  return rows.data.filter((row) => (row.status === "ready" || row.status === "pending") && wanted.some((number) => number.toLowerCase() === row.student_number.toLowerCase()));
}

/** Names and update times for the small board pictures. No image bytes. A pending photo is named, and its picture is not sent. */
export const getListedPortraitIndex = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const rows = await listedPortraitRows({ supabase: context.supabase, role: who(context).role }, data.classId);
    return rows.map((row) => ({ studentNumber: row.student_number, updatedAt: row.updated_at, status: row.status === "pending" ? "pending" as const : "ready" as const }));
  });

/** One 32px portrait. The full private file is not sent for a board picture. */
export const getListedPortraitThumb = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid(), studentNumber: z.string().min(1).max(40), updatedAt: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ context, data }) => {
    const rows = await listedPortraitRows({ supabase: context.supabase, role: who(context).role }, data.classId);
    const row = rows.find((item) => item.student_number.toLowerCase() === data.studentNumber.toLowerCase() && item.updated_at === data.updatedAt);
    if (!row || row.status !== "ready") return null;
    const file = await context.supabase.storage.from("portraits").download(portraitThumbPath(row.student_number), { cacheNonce: row.updated_at });
    if (file.error || !file.data) return null;
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    return { studentNumber: row.student_number, image: Buffer.from(bytes).toString("base64"), updatedAt: row.updated_at };
  });

function studentPhoto(image: string): Uint8Array {
  const bytes = Buffer.from(image.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, ""), "base64");
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50;
  if (!jpeg && !png) throw new Error("Could not read that photo.");
  return new Uint8Array(bytes);
}

type PortraitStore = Caller & { supabase: SupabaseClient<Database> };

async function readReadyPortrait(context: PortraitStore, studentNumber: string) {
  const row = await context.supabase.from("portraits").select("storage_path,status,updated_at").eq("student_number", studentNumber).maybeSingle();
  if (row.error || !row.data || row.data.status !== "ready") return null;
  const file = await context.supabase.storage.from("portraits").download(row.data.storage_path, { cacheNonce: row.data.updated_at }, { cache: "no-store" });
  if (file.error || !file.data) return null;
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  return { ok: true as const, image: Buffer.from(bytes).toString("base64"), updatedAt: row.data.updated_at };
}

/** Stores the camera photo and leaves it pending until it is made into an AI icon. The photo is not sent to Pollinations and is not shown as the icon. */
async function storeStudentPhoto(context: PortraitStore, image: string) {
  const id = who(context);
  if (id.role !== "student" || !id.studentNumber) throw new Error("Only a student can save a profile picture.");
  const existing = await context.supabase.from("portraits").select("status").eq("student_number", id.studentNumber).maybeSingle();
  if (existing.error) throw new Error("Could not save your picture.");
  if ((existing.data?.status === "ready" || existing.data?.status === "pending") && !canReplacePortrait(context.email)) throw new Error("Your icon is already saved.");
  const photo = fitPortraitJpeg(studentPhoto(image));
  if (!photo) throw new Error("Could not read that photo.");
  const path = portraitFilePath(id.studentNumber);
  const stored = await context.supabase.storage.from("portraits").upload(path, photo, { upsert: true, contentType: "image/jpeg", cacheControl: "0" });
  if (stored.error) throw new Error("Could not store your picture.");
  const updatedAt = new Date().toISOString();
  const saved = await context.supabase.from("portraits").upsert({
    student_number: id.studentNumber,
    storage_path: path,
    status: "pending",
    updated_at: updatedAt,
  }, { onConflict: "student_number" });
  if (saved.error) throw new Error("Could not save your picture.");
  return { ok: true as const, image: null, status: "pending" as const, updatedAt };
}

async function readSavedPortrait(context: PortraitStore, studentNumber: string) {
  const row = await context.supabase.from("portraits").select("storage_path,status,updated_at").eq("student_number", studentNumber).maybeSingle();
  if (row.error || !row.data) return null;
  if (row.data.status === "pending") return { ok: true as const, image: null, status: "pending" as const, updatedAt: row.data.updated_at };
  return readReadyPortrait(context, studentNumber);
}

/**
 * Older pages send the camera photo here first, then call save with no photo.
 * This stores the photo. It does not call Pollinations.
 */
export const generatePortrait = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    const image = portraitSaveImage(d);
    if (!image) throw new Error("Could not save your picture.");
    return { image };
  })
  .handler(async ({ context, data }) => storeStudentPhoto(context, data.image));

/** Saves the camera photo. The photo stays hidden until it is made into an AI icon. Pollinations is not called. */
export const savePortrait = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => ({ image: portraitSaveImage(d) }))
  .handler(async ({ context, data }) => {
    if (data.image) return storeStudentPhoto(context, data.image);
    const id = who(context);
    if (id.role !== "student" || !id.studentNumber) throw new Error("Only a student can save a profile picture.");
    const saved = await readSavedPortrait(context, id.studentNumber);
    if (!saved) throw new Error("Could not save your picture.");
    return saved;
  });

export const getRoster = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const { data: rows, error } = await context.supabase.from("students").select("id,name,class_number,class_label,student_number").eq("class_id", data.classId).order("class_number");
    if (error) throw new Error("Could not load students");
    return [...rows].sort(compareClassRoster);
  });

export const getEntrySheet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const d = await loadClass(context.supabase, data.classId);
    if (!d) throw new Error("Class not found");
    return { students: [...d.students].sort(compareClassRoster), assessments: d.assessments, scores: [...d.map.values()], paper2: showsPaper2(d.cls.name, d.cls.paper2) };
  });

const entry = z.object({
  student_id: z.string().uuid(),
  grade: z.enum(GRADES).nullable(),
  score: z.number().min(0).nullable(),
  absent: z.boolean(),
});
export const saveScores = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    assessmentId: z.string().uuid(),
    title: z.string().trim().min(1).max(80),
    givenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    correctionDue: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    total: z.number().positive().nullable(),
    entries: z.array(entry),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const db = context.supabase;
    const existing = await db.from("assessments").select("kind,class_id").eq("id", data.assessmentId).maybeSingle();
    if (existing.error || !existing.data) throw new Error("Could not save the assessment");
    const kind = existing.data.kind as Kind;
    if (kind !== "HW") {
      const roster = await db.from("students").select("id").eq("class_id", existing.data.class_id);
      if (roster.error) throw new Error("Could not save scores");
      const byStudent = new Map(data.entries.map((entry) => [entry.student_id, entry]));
      const lines = [
        ...(roster.data ?? []).map((student) => ({ score: byStudent.get(student.id)?.score ?? null, absent: byStudent.get(student.id)?.absent ?? false })),
        ...data.entries.filter((entry) => !(roster.data ?? []).some((student) => student.id === entry.student_id)).map((entry) => ({ score: entry.score, absent: entry.absent })),
      ];
      const warning = scoreSheetWarning(kind, data.total, lines);
      if (warning) throw new Error(warning);
    }
    const correctionDue = isTestKind(kind) ? data.correctionDue : null;
    const up = await db.from("assessments").update({ total: data.total, title: data.title, given_on: data.givenOn, correction_due: correctionDue }).eq("id", data.assessmentId);
    if (up.error) throw new Error(up.error.code === "23505" ? "That name is already used in this class." : "Could not save the assessment");
    const previous = await db.from("scores").select("student_id,grade,score,absent").eq("assessment_id", data.assessmentId);
    if (previous.error) throw new Error("Could not save scores");
    const rows = data.entries.map((e) => ({ assessment_id: data.assessmentId, ...e, updated_at: new Date().toISOString() }));
    if (rows.length) {
      const r = await db.from("scores").upsert(rows, { onConflict: "assessment_id,student_id" });
      if (r.error) throw new Error("Could not save scores");
    }
    const mail = await queueSavedNotices(db, existing.data.class_id, data.assessmentId, kind, data.title, previous.data ?? [], data.entries);
    return { saved: rows.length, mail };
  });

export const addAssessment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    classId: z.string().uuid(),
    kind: z.enum(KINDS),
    title: z.string().trim().min(1).max(80),
    givenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const db = context.supabase;
    if (data.kind === "FINAL2") {
      const cls = await db.from("classes").select("name,paper2").eq("id", data.classId).maybeSingle();
      if (!cls.data || !showsPaper2(cls.data.name, cls.data.paper2)) throw new Error("This class does not have Paper 2.");
    }
    const { data: last } = await db.from("assessments").select("position").eq("class_id", data.classId).order("position", { ascending: false }).limit(1);
    const position = (last?.[0]?.position ?? 0) + 1;
    const r = await db.from("assessments").insert({ class_id: data.classId, kind: data.kind, title: data.title, given_on: data.givenOn, position }).select("id").single();
    if (r.error) throw new Error(r.error.code === "23505" ? "That name is already used in this class." : "Could not add assessment");
    const mail = await queueCreatedNotices(db, data.classId, r.data.id, data.kind, data.title);
    return { id: r.data.id, mail };
  });

export const deleteAssessment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ assessmentId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const db = context.supabase;
    const paper = await db.from("assessments").select("id,title").eq("id", data.assessmentId).maybeSingle();
    if (paper.error || !paper.data) throw new Error("Could not find that paper.");
    const photos = await db.from("corrections").select("storage_path").eq("assessment_id", data.assessmentId);
    if (photos.error) throw new Error("Could not find the correction photos.");
    const paths = (photos.data ?? []).map((row) => row.storage_path);
    if (paths.length) {
      const removed = await db.storage.from("corrections").remove(paths);
      if (removed.error) throw new Error("Could not remove the correction photos.");
    }
    const gone = await db.from("assessments").delete().eq("id", data.assessmentId);
    if (gone.error) throw new Error("Could not delete the paper.");
    return { ok: true as const, title: paper.data.title };
  });

export const createClass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: z.string().trim().min(1).max(20), term: z.enum(["T1", "T2"]), roster: z.string().max(50000), paper2: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const { rows, errors } = parseRoster(data.roster);
    if (errors.length) return { ok: false as const, error: `Some roster lines could not be read:\n${errors.slice(0, 5).join("\n")}` };
    if (!rows.length) return { ok: false as const, error: "Paste at least one student." };
    const db = context.supabase;
    const name = data.name.toUpperCase();
    const paper2 = showsPaper2(name, data.paper2);
    const c = await db.from("classes").insert({ name, term: data.term, paper2 }).select("id").single();
    if (c.error) return { ok: false as const, error: c.error.code === "23505" ? `${data.name.toUpperCase()} ${data.term} already exists.` : "Could not create the class." };
    const s = await db.from("students").insert(rows.map((r) => ({ ...r, class_id: c.data.id })));
    if (s.error) {
      await db.from("classes").delete().eq("id", c.data.id);
      return { ok: false as const, error: s.error.code === "23505" ? "The roster has a repeated student number." : "Could not save the roster." };
    }
    const starter = STARTER.filter((a) => paper2 || a.kind !== "FINAL2");
    const seeded = await db.from("assessments").insert(starter.map((a, i) => ({ class_id: c.data.id, kind: a.kind, title: a.title, position: i + 1 })));
    if (seeded.error) {
      await db.from("classes").delete().eq("id", c.data.id);
      return { ok: false as const, error: "Could not add the starting assessments." };
    }
    return { ok: true as const, id: c.data.id, count: rows.length };
  });

async function removeCorrectionFiles(db: SupabaseClient<Database>, paths: string[]) {
  if (!paths.length) return;
  const removed = await db.storage.from("corrections").remove(paths);
  if (removed.error) throw new Error("Could not remove the correction photos.");
}

export const addClassStudents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid(), roster: z.string().max(50000) }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const { rows, errors } = parseRoster(data.roster);
    if (errors.length) return { ok: false as const, error: `Some roster lines could not be read:\n${errors.slice(0, 5).join("\n")}` };
    if (!rows.length) return { ok: false as const, error: "Paste at least one student." };
    const db = context.supabase;
    const cls = await db.from("classes").select("id").eq("id", data.classId).maybeSingle();
    if (cls.error || !cls.data) return { ok: false as const, error: "Class not found." };
    const existing = await db.from("students").select("student_number").eq("class_id", data.classId);
    if (existing.error) return { ok: false as const, error: "Could not load the roster." };
    const taken = new Set((existing.data ?? []).map((row) => row.student_number.trim().toLowerCase()));
    const incoming = new Set<string>();
    for (const row of rows) {
      const number = row.student_number.trim().toLowerCase();
      if (taken.has(number) || incoming.has(number)) return { ok: false as const, error: "The roster has a repeated student number." };
      incoming.add(number);
    }
    const saved = await db.from("students").insert(rows.map((row) => ({ ...row, class_id: data.classId })));
    if (saved.error) return { ok: false as const, error: saved.error.code === "23505" ? "The roster has a repeated student number." : "Could not save the roster." };
    return { ok: true as const, count: rows.length };
  });

export const removeClassStudent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    classId: z.string().uuid(),
    studentId: z.string().uuid(),
    confirmName: z.string().trim().min(1).max(120),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const db = context.supabase;
    const student = await db.from("students").select("id,name,class_id").eq("id", data.studentId).eq("class_id", data.classId).maybeSingle();
    if (student.error || !student.data) throw new Error("Could not find that student.");
    if (data.confirmName !== student.data.name.trim()) throw new Error("Type the student name to remove this student.");
    const photos = await db.from("corrections").select("storage_path").eq("student_id", data.studentId);
    if (photos.error) throw new Error("Could not find the correction photos.");
    await removeCorrectionFiles(db, (photos.data ?? []).map((row) => row.storage_path));
    const gone = await db.from("students").delete().eq("id", data.studentId).eq("class_id", data.classId);
    if (gone.error) throw new Error("Could not remove the student.");
    return { ok: true as const, name: student.data.name };
  });

export const deleteClass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    classId: z.string().uuid(),
    confirmName: z.string().trim().min(1).max(40),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const db = context.supabase;
    const cls = await db.from("classes").select("id,name,term").eq("id", data.classId).maybeSingle();
    if (cls.error || !cls.data) throw new Error("Could not find that class.");
    const label = classLabel(cls.data);
    if (data.confirmName !== label) throw new Error("Type the class name to delete this class.");
    const papers = await db.from("assessments").select("id").eq("class_id", data.classId);
    if (papers.error) throw new Error("Could not find the class papers.");
    const paperIds = (papers.data ?? []).map((row) => row.id);
    if (paperIds.length) {
      const photos = await db.from("corrections").select("storage_path").in("assessment_id", paperIds);
      if (photos.error) throw new Error("Could not find the correction photos.");
      await removeCorrectionFiles(db, (photos.data ?? []).map((row) => row.storage_path));
    }
    const gone = await db.from("classes").delete().eq("id", data.classId);
    if (gone.error) throw new Error("Could not delete the class.");
    return { ok: true as const, label };
  });

function mailRequest(d: unknown) {
  const pairs = z.object({
    pairs: z.array(z.object({ assessmentId: z.string().uuid(), studentId: z.string().uuid() })).min(1).max(100),
  }).parse(d);
  const token = d && typeof d === "object" && "googleAccessToken" in d ? d.googleAccessToken : "";
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) {
    throw new Error("Google did not provide a usable mail permission.");
  }
  return { ...pairs, googleAccessToken: token };
}

export const sendRequizRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(mailRequest)
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const ids = [...new Set(data.pairs.map((pair) => pair.assessmentId))];
    const found = await context.supabase.from("assessments").select("id,class_id,kind,title").in("id", ids);
    if (found.error || !found.data?.length) throw new Error("Could not find those quizzes");
    const classIds = new Set(found.data.map((row) => row.class_id));
    if (classIds.size !== 1) throw new Error("Choose quizzes from one class");
    if (found.data.some((row) => row.kind !== "SQ" && row.kind !== "CQ")) throw new Error("Re-quiz requests are only for section and chapter quizzes");
    if (found.data.some((row) => !isRequizPaper(row.title))) throw new Error("JFQ and post-test follow-up quizzes are not emailed.");
    const classId = found.data[0]!.class_id;
    const loaded = await loadClass(context.supabase, classId);
    if (!loaded) throw new Error("Class not found");
    const prepared = requizOutbound(data.pairs, requizItems(loaded.assessments, loaded.students, loaded.map), loaded.students);
    if (!requizSelectionCovered(prepared, data.pairs)) throw new Error("Only selected re-quiz rows can be emailed.");
    return deliverRequizMail(prepared, data.googleAccessToken, fetch);
  });

const WAITING_MAIL = "Email is waiting. The paper is saved.";

type NoticeMail = { waiting: number; blocked: string | null };

async function classNoticeStudents(db: SupabaseClient<Database>, classId: string) {
  const rows = await db.from("students").select("id,name,student_number,practice").eq("class_id", classId);
  if (rows.error) return null;
  return rows.data ?? [];
}

async function classNoticeClass(db: SupabaseClient<Database>, classId: string): Promise<GradeNoticeClass | null> {
  const row = await db.from("classes").select("name,term").eq("id", classId).maybeSingle();
  if (row.error || !row.data) return null;
  return { name: row.data.name, term: row.data.term };
}

async function storeNotices(db: SupabaseClient<Database>, classId: string, assessmentId: string, notices: PreparedGradeNotice[]): Promise<NoticeMail> {
  if (!notices.length) return { waiting: 0, blocked: null };
  const saved = await db.from("grade_notices").insert(notices.map((notice) => ({
    class_id: classId,
    assessment_id: assessmentId,
    student_id: notice.studentId,
    notice_kind: notice.kind,
    recipient: notice.to,
    student_name: notice.name,
    paper_title: notice.title,
    subject: notice.subject,
    body: notice.text,
    status: "waiting",
  })));
  if (saved.error) return { waiting: notices.length, blocked: WAITING_MAIL };
  return { waiting: notices.length, blocked: WAITING_MAIL };
}

async function queueCreatedNotices(db: SupabaseClient<Database>, classId: string, assessmentId: string, kind: Kind, title: string): Promise<NoticeMail> {
  try {
    const students = await classNoticeStudents(db, classId);
    if (!students) return { waiting: 0, blocked: WAITING_MAIL };
    const cls = await classNoticeClass(db, classId);
    return storeNotices(db, classId, assessmentId, createdGradeNotices({ kind, title }, students, cls));
  } catch {
    return { waiting: 0, blocked: WAITING_MAIL };
  }
}

async function queueSavedNotices(
  db: SupabaseClient<Database>,
  classId: string,
  assessmentId: string,
  kind: Kind,
  title: string,
  previous: { student_id: string; grade: string | null; score: number | null; absent: boolean }[],
  next: { student_id: string; grade: string | null; score: number | null; absent: boolean }[],
): Promise<NoticeMail> {
  try {
    const students = await classNoticeStudents(db, classId);
    if (!students) return { waiting: 0, blocked: WAITING_MAIL };
    const cls = await classNoticeClass(db, classId);
    return storeNotices(db, classId, assessmentId, savedGradeNotices(
      { kind, title },
      students,
      previous.map((row) => ({ ...row, score: row.score == null ? null : Number(row.score) })),
      next,
      cls,
    ));
  } catch {
    return { waiting: 0, blocked: WAITING_MAIL };
  }
}

export const listWaitingGradeNotices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const rows = await context.supabase.from("grade_notices").select("id,recipient,student_name,paper_title,subject,body,notice_kind,created_at").eq("class_id", data.classId).eq("status", "waiting").order("created_at");
    if (rows.error) return { waiting: 0, notices: [] as { id: string; recipient: string; student_name: string; paper_title: string; subject: string; body: string; notice_kind: string }[] };
    const cls = await classNoticeClass(context.supabase, data.classId);
    const notices = (rows.data ?? []).filter((row) => classMailRecipientAllowed(row.recipient, cls));
    return { waiting: notices.length, notices };
  });

function gradeMailToken(d: unknown) {
  const input = z.object({ classId: z.string().uuid() }).parse(d);
  const token = d && typeof d === "object" && "googleAccessToken" in d ? d.googleAccessToken : "";
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) {
    throw new Error("Google did not provide a usable mail permission.");
  }
  return { ...input, googleAccessToken: token };
}

export const sendWaitingGradeNotices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(gradeMailToken)
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const rows = await context.supabase.from("grade_notices").select("id,recipient,subject,body").eq("class_id", data.classId).eq("status", "waiting").order("created_at").limit(100);
    if (rows.error) return { ok: false as const, needsConsent: false, sent: 0, blocked: WAITING_MAIL };
    const cls = await classNoticeClass(context.supabase, data.classId);
    const waiting = (rows.data ?? []).filter((row) => classMailRecipientAllowed(row.recipient, cls));
    if (!waiting.length) return { ok: true as const, needsConsent: false as const, sent: 0 };
    const result = await deliverGradeMail(waiting.map((row) => ({
      to: row.recipient,
      from: "chyeung@hlc.edu.hk",
      subject: row.subject,
      text: row.body,
    })), data.googleAccessToken, fetch);
    if (result.sent > 0) {
      const sentIds = waiting.slice(0, result.sent).map((row) => row.id);
      await context.supabase.from("grade_notices").update({ status: "sent", sent_at: new Date().toISOString() }).in("id", sentIds);
    }
    if (result.ok) return result;
    return { ...result, blocked: result.blocked || WAITING_MAIL };
  });

export const setRequizDone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ assessmentId: z.string().uuid(), studentId: z.string().uuid(), done: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const r = await context.supabase.from("scores").update({ requiz_done: data.done }).eq("assessment_id", data.assessmentId).eq("student_id", data.studentId);
    if (r.error) throw new Error("Could not update re-quiz");
    return { ok: true };
  });

type ClassRow = { id: string; name: string; term: string; created_at: string };

function embeddedClass(value: ClassRow | ClassRow[] | null): ClassRow | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

type Db = Parameters<typeof loadClass>[0];
type Loaded = NonNullable<Awaited<ReturnType<typeof loadClass>>>;

type StoredPage = { check: PhotoCheck | null; mark: ReviewMark | null; approved: boolean; mime: string | null; image: string | null };

async function readStoredImage(db: Db, path: string): Promise<{ mime: string; image: string } | null> {
  const file = await db.storage.from("corrections").download(path);
  if (file.error || !file.data) return null;
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  const mime = bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : "image/jpeg";
  return { mime, image: Buffer.from(bytes).toString("base64") };
}

type CorrectionRecord = { assessment_id: string; student_id: string; storage_path: string; page: number; mark: string | null; approved: boolean; verdict: string | null };

async function correctionRecords(db: Db, assessmentIds: string[], studentId?: string) {
  if (!assessmentIds.length) return [] as CorrectionRecord[];
  let query = db.from("corrections").select("assessment_id,student_id,storage_path,page,mark,approved,verdict").in("assessment_id", assessmentIds);
  if (studentId) query = query.eq("student_id", studentId);
  const rows = await query;
  if (rows.error) throw new Error("Could not load correction photos");
  return [...(rows.data ?? [])].sort((a, b) => a.page - b.page);
}

function recordCheck(row: { verdict: string | null }): PhotoCheck {
  return photoFromVerdict(row.verdict) ?? { blank: false, accepted: false, verdict: "not-corrected" };
}

async function photosFor(db: Db, assessmentIds: string[], studentId?: string) {
  const photos = new Map<string, StoredPage[]>();
  const list = await correctionRecords(db, assessmentIds, studentId);
  for (let i = 0; i < list.length; i += 4) {
    const batch = list.slice(i, i + 4);
    const checked = await Promise.all(batch.map(async (row) => {
      const file = await readStoredImage(db, row.storage_path);
      const stored: StoredPage = {
        check: recordCheck(row),
        mark: storedMark(row.mark, row.verdict),
        approved: row.approved,
        mime: file?.mime ?? null,
        image: file?.image ?? null,
      };
      return [key(row.assessment_id, row.student_id), stored] as const;
    }));
    for (const [id, page] of checked) photos.set(id, [...(photos.get(id) ?? []), page]);
  }
  return photos;
}

function correctionDuePapers<T extends { kind: Kind; correctionDue?: string | null }>(papers: readonly T[]) {
  return papers.filter((paper) => isTestKind(paper.kind) && !!paper.correctionDue);
}

function studentCorrectionList(loaded: Loaded, studentId: string, photos: Map<string, StoredPage[]>, excused: Set<string>) {
  return correctionDuePapers(loaded.assessments).map((paper) => {
    const pages = photos.get(key(paper.id, studentId)) ?? [];
    const excusedPaper = excused.has(key(paper.id, studentId));
    const status = excusedPaper ? "excused" as const : correctionPaperStatus(pages);
    return {
      assessmentId: paper.id,
      title: paper.title,
      kind: paper.kind,
      due: paper.correctionDue ?? "",
      uploaded: !excusedPaper && pages.length > 0,
      pages: excusedPaper ? 0 : pages.length,
      accepted: status === "approved" || status === "excused",
      note: correctionStudentLine(status),
      previews: excusedPaper ? [] : pages.flatMap((page) => page.image && page.mime ? [{ mime: page.mime, image: page.image }] : []),
    };
  });
}

async function listExcuses(db: Db, assessmentIds: string[], studentId?: string) {
  if (!assessmentIds.length) return [] as { assessment_id: string; student_id: string }[];
  let query = db.from("correction_excuses").select("assessment_id,student_id").in("assessment_id", assessmentIds);
  if (studentId) query = query.eq("student_id", studentId);
  const rows = await query;
  if (rows.error) throw new Error("Could not load correction excuses");
  return rows.data ?? [];
}

async function hesForClass(db: Db, loaded: Loaded, excused: Set<string>) {
  const today = hongKongToday();
  const papers = correctionDuePapers(loaded.assessments);
  const saved = await correctionRecords(db, papers.map((paper) => paper.id));
  const photos = new Map<string, PhotoCheck[]>();
  for (const row of saved) photos.set(key(row.assessment_id, row.student_id), [...(photos.get(key(row.assessment_id, row.student_id)) ?? []), recordCheck(row)]);
  const rows: { studentId: string; name: string; classNumber: number; classLabel: string; assessmentId: string; title: string; due: string; reason: HesReason; line: string }[] = [];
  for (const paper of papers) {
    for (const student of [...loaded.students].sort(compareClassRoster)) {
      const photo = combinePages(photos.get(key(paper.id, student.id)) ?? []);
      const outcome = correctionOutcome({ due: paper.correctionDue ?? null, today, photo, excused: excused.has(key(paper.id, student.id)) });
      if (!outcome.detain || !outcome.reason) continue;
      rows.push({
        studentId: student.id,
        name: student.name,
        classNumber: student.class_number,
        classLabel: student.class_label,
        assessmentId: paper.id,
        title: paper.title,
        due: paper.correctionDue ?? "",
        reason: outcome.reason,
        line: hesTeacherLine(outcome.reason),
      });
    }
  }
  return groupDetention(rows);
}

async function savedCorrectionPhotos(db: Db, loaded: Loaded) {
  const ids = loaded.assessments.map((paper) => paper.id);
  if (!ids.length) return [];
  const rows = await db.from("corrections").select("assessment_id,student_id,uploaded_at,page,mark,approved,verdict,storage_path").in("assessment_id", ids);
  if (rows.error) throw new Error("Could not load correction photos");
  const papers = new Map(loaded.assessments.map((paper) => [paper.id, paper]));
  const students = new Map(loaded.students.map((student) => [student.id, student]));
  const ready = (rows.data ?? []).flatMap((row) => {
    const paper = papers.get(row.assessment_id);
    const student = students.get(row.student_id);
    if (!paper || !student) return [];
    return [{
      assessmentId: paper.id,
      title: paper.title,
      studentId: student.id,
      name: student.name,
      classNumber: student.class_number,
      page: row.page,
      uploadedAt: row.uploaded_at,
      mark: storedMark(row.mark, row.verdict),
      approved: row.approved,
      mime: null,
      image: null,
    }];
  });
  return ready.sort((a, b) => a.title.localeCompare(b.title) || a.classNumber - b.classNumber || a.page - b.page);
}

export const previewCorrectionRow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ assessmentId: z.string().uuid(), studentId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const rows = await context.supabase.from("corrections").select("page,storage_path").eq("assessment_id", data.assessmentId).eq("student_id", data.studentId).order("page");
    if (rows.error) throw new Error("Could not load that preview.");
    const pages = [];
    for (const row of rows.data ?? []) {
      const file = await context.supabase.storage.from("corrections").download(row.storage_path);
      if (file.error || !file.data) continue;
      const preview = smallCorrectionPreview(new Uint8Array(await file.data.arrayBuffer()));
      if (preview) pages.push({ page: row.page, mime: preview.mime, image: preview.image });
    }
    return { pages };
  });

export const openCorrectionPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ assessmentId: z.string().uuid(), studentId: z.string().uuid(), page: z.number().int().positive() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const row = await context.supabase.from("corrections").select("storage_path").eq("assessment_id", data.assessmentId).eq("student_id", data.studentId).eq("page", data.page).maybeSingle();
    if (row.error || !row.data) throw new Error("No correction photo is saved for that student.");
    const file = await context.supabase.storage.from("corrections").download(row.data.storage_path);
    if (file.error || !file.data) throw new Error("Could not open the correction photo.");
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    const mime = bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : "image/jpeg";
    return { mime, image: Buffer.from(bytes).toString("base64") };
  });

export const uploadCorrection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    assessmentId: z.string().uuid(),
    image: z.string().min(32).max(7_000_000),
    studentId: z.string().uuid().optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const id = who(context);
    let student: { id: string; class_id: string } | undefined;
    if (id.role === "student" && id.studentNumber) {
      const numbers = [...new Set([id.studentNumber, id.studentNumber.toUpperCase()])];
      const found = await context.supabase.from("students").select("id,class_id,student_number").in("student_number", numbers);
      if (found.error) throw new Error("Could not find your class record.");
      student = (found.data ?? []).find((row) => rosterRowMatchesSession(row.student_number, context.email));
    } else if (id.role === "teacher" && data.studentId) {
      const found = await context.supabase.from("students").select("id,class_id").eq("id", data.studentId).maybeSingle();
      if (found.error) throw new Error("Could not find that student.");
      student = found.data ?? undefined;
    }
    if (!student) throw new Error("Could not find your class record.");
    const paper = await context.supabase.from("assessments").select("id,class_id,kind,correction_due").eq("id", data.assessmentId).maybeSingle();
    if (paper.error || !paper.data || paper.data.class_id !== student.class_id) throw new Error("Could not find that paper.");
    if (!isTestKind(paper.data.kind as Kind) || !paper.data.correction_due) throw new Error("This paper has no correction deadline.");
    const excuse = await context.supabase.from("correction_excuses").select("student_id").eq("assessment_id", data.assessmentId).eq("student_id", student.id).maybeSingle();
    if (excuse.error) throw new Error("Could not save the correction.");
    if (excuse.data) throw new Error(CORRECTION_EXCUSED);
    const bytes = Buffer.from(data.image.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, ""), "base64");
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const png = bytes[0] === 0x89 && bytes[1] === 0x50;
    if (!jpeg && !png) throw new Error("Upload a JPEG or PNG photo of the corrected paper.");
    const photo = inspectCorrectionBytes(new Uint8Array(bytes));
    const previous = await context.supabase.from("corrections").select("page,approved").eq("assessment_id", data.assessmentId).eq("student_id", student.id).order("page", { ascending: false });
    if (previous.error) throw new Error("Could not save the correction.");
    const savedPages = previous.data ?? [];
    if (savedPages.length > 0 && savedPages.every((row) => row.approved)) throw new Error("This paper has already been seen.");
    const page = (savedPages[0]?.page ?? 0) + 1;
    const path = `${student.id}/${data.assessmentId}/${page}.${jpeg ? "jpg" : "png"}`;
    const stored = await context.supabase.storage.from("corrections").upload(path, bytes, {
      upsert: false,
      contentType: jpeg ? "image/jpeg" : "image/png",
    });
    if (stored.error) throw new Error("Could not store the photo.");
    const saved = await context.supabase.from("corrections").insert({
      assessment_id: data.assessmentId,
      student_id: student.id,
      page,
      storage_path: path,
      uploaded_at: new Date().toISOString(),
      blank: photo.blank,
      has_green: photo.accepted,
      mark: reviewMark(photo),
      verdict: photo.verdict,
    });
    if (saved.error) throw new Error("Could not save the correction.");
    return { ok: true as const, accepted: false, page, message: CORRECTION_SUBMITTED };
  });

const reviewInput = z.object({
  assessmentId: z.string().uuid(),
  studentId: z.string().uuid(),
  page: z.number().int().positive(),
});

export const setCorrectionReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => reviewInput.extend({ mark: z.enum(["red", "yellow", "green"]) }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const saved = await context.supabase.from("corrections").update({ mark: data.mark }).eq("assessment_id", data.assessmentId).eq("student_id", data.studentId).eq("page", data.page);
    if (saved.error) throw new Error("Could not save that review.");
    return { ok: true as const };
  });

export const approveCorrection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => reviewInput.parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const saved = await context.supabase.from("corrections").update({ approved: true }).eq("assessment_id", data.assessmentId).eq("student_id", data.studentId).eq("page", data.page);
    if (saved.error) throw new Error("Could not approve that page.");
    return { ok: true as const };
  });

export const deleteCorrectionPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => reviewInput.parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const row = await context.supabase.from("corrections").select("storage_path,approved").eq("assessment_id", data.assessmentId).eq("student_id", data.studentId).eq("page", data.page).maybeSingle();
    if (row.error || !row.data) throw new Error("That page is not saved.");
    if (!row.data.approved) throw new Error("Approve this page before deleting it.");
    const removed = await context.supabase.storage.from("corrections").remove([row.data.storage_path]);
    if (removed.error) throw new Error("Could not delete the photo.");
    const gone = await context.supabase.from("corrections").delete().eq("assessment_id", data.assessmentId).eq("student_id", data.studentId).eq("page", data.page);
    if (gone.error) throw new Error("Could not delete the photo.");
    return { ok: true as const };
  });

export const setCorrectionExcuses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    assessmentId: z.string().uuid(),
    studentIds: z.array(z.string().uuid()).min(1).max(80),
    excused: z.boolean(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const paper = await context.supabase.from("assessments").select("id,class_id,kind,correction_due").eq("id", data.assessmentId).maybeSingle();
    if (paper.error || !paper.data?.correction_due || !isTestKind(paper.data.kind as Kind)) throw new Error("Could not find that paper.");
    const unique = [...new Set(data.studentIds)];
    const roster = await context.supabase.from("students").select("id").eq("class_id", paper.data.class_id).in("id", unique);
    if (roster.error) throw new Error("Could not save that excuse.");
    const allowed = new Set((roster.data ?? []).map((row) => row.id));
    if (unique.some((id) => !allowed.has(id))) throw new Error("Could not save that excuse.");
    if (data.excused) {
      const saved = await context.supabase.from("correction_excuses").upsert(
        unique.map((studentId) => ({ assessment_id: data.assessmentId, student_id: studentId })),
        { onConflict: "assessment_id,student_id", ignoreDuplicates: true },
      );
      if (saved.error) throw new Error("Could not save that excuse.");
    } else {
      const removed = await context.supabase.from("correction_excuses").delete().eq("assessment_id", data.assessmentId).in("student_id", unique);
      if (removed.error) throw new Error("Could not clear that excuse.");
    }
    return { ok: true as const };
  });

/** Record that the signed-in student is using the site. A teacher call does nothing. */
export const recordStudentVisit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (who(context).role !== "student") return { ok: false as const };
    const touched = await context.supabase.rpc("touch_last_seen");
    if (touched.error) throw new Error("Could not record that visit");
    return { ok: true as const };
  });

/** Teacher: whole-class view (or a student preview). Student: own marks plus top-3 names. */
export const getView = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid().nullable(), previewStudentId: z.string().uuid().nullable() }).parse(d))
  .handler(async ({ context, data }) => {
    const id = who(context);
    if (id.role === "teacher") {
      if (data.previewStudentId) {
        const { data: st } = await context.supabase.from("students").select("id,class_id").eq("id", data.previewStudentId).maybeSingle();
        if (!st) throw new Error("Student not found");
        const d = await loadClass(context.supabase, st.class_id);
        if (!d) throw new Error("Class not found");
        const dueIds = correctionDuePapers(d.assessments).map((paper) => paper.id);
        const [photos, excuses] = await Promise.all([photosFor(context.supabase, dueIds, st.id), listExcuses(context.supabase, dueIds, st.id)]);
        return { ...buildStudentView(d, st.id, [{ id: d.cls.id, label: classLabel(d.cls) }]), corrections: studentCorrectionList(d, st.id, photos, new Set(excuses.map((row) => key(row.assessment_id, row.student_id)))) };
      }
      if (!data.classId) return { role: "empty" as const };
      const d = await loadClass(context.supabase, data.classId);
      if (!d) throw new Error("Class not found");
      const dueIds = correctionDuePapers(d.assessments).map((paper) => paper.id);
      const excuses = await listExcuses(context.supabase, dueIds);
      const excused = new Set(excuses.map((row) => key(row.assessment_id, row.student_id)));
      return {
        ...buildTeacherView(d),
        hes: await hesForClass(context.supabase, d, excused),
        correctionPhotos: await savedCorrectionPhotos(context.supabase, d),
        correctionPapers: correctionDuePapers(d.assessments).map((paper) => ({ id: paper.id, title: paper.title, kind: paper.kind, due: paper.correctionDue ?? "" })),
        excuses: excuses.map((row) => ({ assessmentId: row.assessment_id, studentId: row.student_id })),
      };
    }
    const number = id.studentNumber ?? "";
    if (id.role !== "student" || !number) return { role: "none" as const, studentNumber: number };
    const numbers = [...new Set([number, number.toUpperCase()])];
    const { data: mine, error } = await context.supabase
      .from("students")
      .select("id,class_id,student_number,classes(id,name,term,created_at)")
      .in("student_number", numbers);
    if (error) throw new Error("Could not load your classes");
    const rows = (mine ?? [])
      .map((r) => {
        const cls = embeddedClass(r.classes as ClassRow | ClassRow[] | null);
        if (!cls || !rosterRowMatchesSession(r.student_number, context.email)) return null;
        return { id: r.id, class_id: r.class_id, classes: cls };
      })
      .filter((r): r is NonNullable<typeof r> => r != null)
      .sort((a, b) => (a.classes.created_at < b.classes.created_at ? 1 : -1));
    if (!rows.length) return { role: "none" as const, studentNumber: number };
    const pick = rows.find((r) => r.class_id === data.classId) ?? rows[0]!;
    const loaded = await loadClass(context.supabase, pick.class_id);
    if (!loaded) return { role: "none" as const, studentNumber: number };
    const [highlights, stats] = await Promise.all([
      context.supabase.rpc("quiz_highlights", { p_class_id: pick.class_id }),
      context.supabase.rpc("paper_stats", { p_class_id: pick.class_id }),
    ]);
    if (highlights.error || highlights.data == null) throw new Error("Could not load quiz names");
    if (stats.error || stats.data == null) throw new Error("Could not load class averages");
    const dueIds = correctionDuePapers(loaded.assessments).map((paper) => paper.id);
    const [photos, excuses] = await Promise.all([photosFor(context.supabase, dueIds, pick.id), listExcuses(context.supabase, dueIds, pick.id)]);
    return {
      ...buildStudentViewSafe(
        loaded,
        pick.id,
        rows.map((r) => ({ id: r.class_id, label: classLabel(r.classes) })),
        parseHighlight(highlights.data),
        parsePaperStats(stats.data),
      ),
      corrections: studentCorrectionList(loaded, pick.id, photos, new Set(excuses.map((row) => key(row.assessment_id, row.student_id)))),
    };
  });
