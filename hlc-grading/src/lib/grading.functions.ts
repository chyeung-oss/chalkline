import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildStudentView, buildStudentViewSafe, buildTeacherView, loadClass, parseHighlight, parsePaperStats } from "./grading.server";
import { GRADES, KINDS, parseRoster, portalRole, requizAddress, requizItems, requizMessage, rosterRowMatchesSession, showsPaper2, type Kind } from "./scoring";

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
    return data.map((c) => ({ id: c.id, label: classLabel(c) }));
  });

export const getRoster = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const { data: rows, error } = await context.supabase.from("students").select("id,name,class_number,class_label,student_number").eq("class_id", data.classId).order("class_number");
    if (error) throw new Error("Could not load students");
    return rows;
  });

export const getEntrySheet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const d = await loadClass(context.supabase, data.classId);
    if (!d) throw new Error("Class not found");
    return { students: d.students, assessments: d.assessments, scores: [...d.map.values()], paper2: showsPaper2(d.cls.name, d.cls.paper2) };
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
    total: z.number().positive().nullable(),
    entries: z.array(entry),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const db = context.supabase;
    const up = await db.from("assessments").update({ total: data.total, title: data.title, given_on: data.givenOn }).eq("id", data.assessmentId);
    if (up.error) throw new Error(up.error.code === "23505" ? "That name is already used in this class." : "Could not save the assessment");
    const rows = data.entries.map((e) => ({ assessment_id: data.assessmentId, ...e, updated_at: new Date().toISOString() }));
    if (rows.length) {
      const r = await db.from("scores").upsert(rows, { onConflict: "assessment_id,student_id" });
      if (r.error) throw new Error("Could not save scores");
    }
    return { saved: rows.length };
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
    return { id: r.data.id };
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

const MAIL_BLOCKED = "Mail cannot be sent from this app yet. It can only reach Supabase project rynkkwkmnrpjqvhbkxfs with the publishable key. That project has no Edge Function, and the app has no Resend, SMTP, or other mail credential. Supabase Auth mail is only for sign-in messages, not a re-quiz note.";

export const sendRequizRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    pairs: z.array(z.object({ assessmentId: z.string().uuid(), studentId: z.string().uuid() })).min(1).max(100),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const ids = [...new Set(data.pairs.map((pair) => pair.assessmentId))];
    const found = await context.supabase.from("assessments").select("id,class_id,kind").in("id", ids);
    if (found.error || !found.data?.length) throw new Error("Could not find those quizzes");
    const classIds = new Set(found.data.map((row) => row.class_id));
    if (classIds.size !== 1) throw new Error("Choose quizzes from one class");
    if (found.data.some((row) => row.kind !== "SQ" && row.kind !== "CQ")) throw new Error("Re-quiz requests are only for section and chapter quizzes");
    const classId = found.data[0]!.class_id;
    const loaded = await loadClass(context.supabase, classId);
    if (!loaded) throw new Error("Class not found");
    const allowed = new Map(requizItems(loaded.assessments, loaded.students, loaded.map).map((row) => [`${row.assessmentId}:${row.studentId}`, row]));
    const prepared = data.pairs.flatMap((pair) => {
      const row = allowed.get(`${pair.assessmentId}:${pair.studentId}`);
      const student = loaded.students.find((item) => item.id === pair.studentId);
      const to = student ? requizAddress(student.student_number) : null;
      if (!row || !to) return [];
      return [{ to, name: student!.name, title: row.title, ...requizMessage(row.title) }];
    });
    if (prepared.length === 0) throw new Error("None of the selected rows can be emailed");
    return { ok: false as const, blocked: MAIL_BLOCKED, prepared };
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
        return buildStudentView(d, st.id, [{ id: d.cls.id, label: classLabel(d.cls) }]);
      }
      if (!data.classId) return { role: "empty" as const };
      const d = await loadClass(context.supabase, data.classId);
      if (!d) throw new Error("Class not found");
      return buildTeacherView(d);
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
    return buildStudentViewSafe(
      loaded,
      pick.id,
      rows.map((r) => ({ id: r.class_id, label: classLabel(r.classes) })),
      parseHighlight(highlights.data),
      parsePaperStats(stats.data),
    );
  });
