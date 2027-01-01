import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { markClassworkAnswer } from "@/lib/classwork-mark";
import {
  AI_KEY_MISSING,
  canOpenClassworkDoing,
  canPreviewClasswork,
  CLASSWORK_QUESTION_MAX,
  CLASSWORK_QUESTION_MIN,
  MARKING_ROWS_FAILED,
  classworkIdle,
  classworkResult,
  classworkUnmarkedReason,
  grokApiKey,
  isMcChoice,
  type ClassworkKind,
  type ClassworkMark,
} from "@/lib/classwork";
import { portalRole } from "@/lib/scoring";

type Caller = { email: string; appRole: unknown; emailVerified: boolean; google: boolean };

function who(caller: Caller) {
  return portalRole(caller.email, { appRole: caller.appRole, emailVerified: caller.emailVerified, google: caller.google });
}

function mustTeach(caller: Caller) {
  if (who(caller).role !== "teacher") throw new Error("Only the teacher can do this.");
}

const questionInput = z.object({
  kind: z.enum(["mc", "short", "long"]),
  image: z.string().startsWith("data:image/").max(900000),
  answer: z.string().trim().min(1).max(4000),
});

async function mathStudent(supabase: { from: (table: "students") => any }, studentNumber: string | null) {
  if (!studentNumber) return null;
  const row = await supabase.from("students").select("id,class_id,student_number").eq("student_number", studentNumber).maybeSingle();
  if (row.error || !row.data) return null;
  return row.data as { id: string; class_id: string; student_number: string };
}

export const getClassworkAiStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    mustTeach(context);
    return { ready: grokApiKey() != null, message: grokApiKey() ? null : AI_KEY_MISSING };
  });

export const listClasswork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const sets = await context.supabase.from("classwork_sets").select("id,title,created_at").eq("class_id", data.classId).order("created_at", { ascending: false });
    if (sets.error) throw new Error("Could not load classwork.");
    return sets.data ?? [];
  });

export const saveClasswork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    classId: z.string().uuid(),
    title: z.string().trim().min(1).max(80),
    questions: z.array(questionInput).min(CLASSWORK_QUESTION_MIN).max(CLASSWORK_QUESTION_MAX),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const created = await context.supabase.from("classwork_sets").insert({ class_id: data.classId, title: data.title }).select("id").single();
    if (created.error || !created.data) throw new Error("Could not save that classwork.");
    for (const [index, question] of data.questions.entries()) {
      const saved = await context.supabase.from("classwork_questions").insert({
        set_id: created.data.id,
        position: index + 1,
        kind: question.kind,
        prompt: "Question image",
        image: question.image,
        choices: null,
      }).select("id").single();
      if (saved.error || !saved.data) throw new Error("Could not save that classwork.");
      const key = await context.supabase.from("classwork_keys").insert({ question_id: saved.data.id, answer: question.answer });
      if (key.error) throw new Error("Could not save that classwork.");
    }
    return { id: created.data.id };
  });

export const getClassworkLive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid(), setId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const set = await context.supabase.from("classwork_sets").select("id,title,class_id").eq("id", data.setId).eq("class_id", data.classId).maybeSingle();
    if (set.error || !set.data) throw new Error("Could not load that classwork.");
    const [students, questions, attempts] = await Promise.all([
      context.supabase.from("students").select("id,name,class_label,class_number,practice,last_seen_at").eq("class_id", data.classId).order("class_number"),
      context.supabase.from("classwork_questions").select("id,position,kind,prompt,image").eq("set_id", data.setId).order("position"),
      context.supabase.from("classwork_attempts").select("id,student_id,opened_at,last_activity_at,submitted_at").eq("set_id", data.setId),
    ]);
    if (students.error || questions.error || attempts.error) throw new Error("Could not load that classwork.");
    const attemptIds = (attempts.data ?? []).map((row) => row.id);
    const answers = attemptIds.length
      ? await context.supabase.from("classwork_answers").select("id,attempt_id,question_id,response,ink,mark,mark_note,marked_by").in("attempt_id", attemptIds)
      : { data: [], error: null };
    if (answers.error) throw new Error("Could not load that classwork.");
    const keys = await context.supabase.from("classwork_keys").select("question_id,answer").in("question_id", (questions.data ?? []).map((row) => row.id));
    if (keys.error) throw new Error("Could not load that classwork.");
    const keyByQuestion = new Map((keys.data ?? []).map((row) => [row.question_id, row.answer]));
    const now = Date.now();
    const rows = (students.data ?? []).map((student) => {
      const attempt = (attempts.data ?? []).find((row) => row.student_id === student.id);
      const mine = (answers.data ?? []).filter((row) => row.attempt_id === attempt?.id);
      const marks = (questions.data ?? []).map((question) => (mine.find((row) => row.question_id === question.id)?.mark ?? null) as ClassworkMark | null);
      return {
        studentId: student.id,
        name: student.name,
        classLabel: student.class_label,
        classNumber: student.class_number,
        practice: student.practice,
        neverOpenedApp: !student.last_seen_at,
        openedWork: Boolean(attempt?.opened_at),
        done: Boolean(attempt?.submitted_at),
        idle: classworkIdle(attempt?.opened_at, attempt?.last_activity_at, attempt?.submitted_at, now),
        result: attempt?.submitted_at ? classworkResult(marks) : null,
        answers: (questions.data ?? []).map((question) => {
          const hit = mine.find((row) => row.question_id === question.id);
          return {
            answerId: hit?.id ?? null,
            questionId: question.id,
            response: hit?.response ?? "",
            ink: hit?.ink ?? null,
            mark: (hit?.mark ?? null) as ClassworkMark | null,
            note: hit?.mark_note ?? null,
            markedBy: hit?.marked_by ?? null,
          };
        }),
      };
    });
    const unmarkedNotes = rows.flatMap((row) => row.done ? row.answers.filter((answer) => !answer.mark).map((answer) => answer.note) : []);
    const markingMessage = grokApiKey()
      ? (unmarkedNotes.some((note) => note?.trim()) ? classworkUnmarkedReason(unmarkedNotes) : null)
      : AI_KEY_MISSING;
    return {
      title: set.data.title,
      aiReady: grokApiKey() != null,
      aiMessage: grokApiKey() ? null : AI_KEY_MISSING,
      markingMessage,
      questions: (questions.data ?? []).map((question) => ({
        id: question.id,
        position: question.position,
        kind: question.kind as ClassworkKind,
        prompt: question.prompt,
        image: question.image,
        answer: keyByQuestion.get(question.id) ?? "",
      })),
      students: rows,
      groups: {
        right: rows.filter((row) => row.result === "right").map((row) => row.name),
        wrong: rows.filter((row) => row.result === "wrong").map((row) => row.name),
        done: rows.filter((row) => row.done).map((row) => row.name),
        notDone: rows.filter((row) => !row.done).map((row) => row.name),
        idle: rows.filter((row) => row.idle).map((row) => row.name),
        neverOpened: rows.filter((row) => row.neverOpenedApp).map((row) => row.name),
      },
    };
  });

export const setClassworkMark = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    answerId: z.string().uuid(),
    mark: z.enum(["right", "wrong", "partial"]),
  }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const current = await context.supabase.from("classwork_answers").select("mark,mark_note,marked_by").eq("id", data.answerId).maybeSingle();
    if (current.error || !current.data) throw new Error("Could not change that mark.");
    const keepNote = current.data.marked_by === "ai" && Boolean(current.data.mark);
    const saved = await context.supabase.from("classwork_answers").update({
      mark: data.mark,
      mark_note: keepNote ? current.data.mark_note : null,
      marked_by: "teacher",
      marked_at: new Date().toISOString(),
    }).eq("id", data.answerId);
    if (saved.error) throw new Error("Could not change that mark.");
    return { ok: true as const };
  });

export const getClassworkDoing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ setId: z.string().uuid().nullable() }).parse(d))
  .handler(async ({ context, data }) => {
    const id = who(context);
    if (!canOpenClassworkDoing(id.role, context.email)) throw new Error("Classwork is not open yet.");
    if (id.role === "teacher") {
      if (!data.setId) return { preview: true as const, sets: [], set: null };
      const set = await context.supabase.from("classwork_sets").select("id,title,class_id").eq("id", data.setId).maybeSingle();
      if (set.error || !set.data) throw new Error("Could not load that classwork.");
      const [questions, sets] = await Promise.all([
        context.supabase.from("classwork_questions").select("id,position,kind,prompt,choices,image").eq("set_id", data.setId).order("position"),
        context.supabase.from("classwork_sets").select("id,title,created_at").eq("class_id", set.data.class_id).order("created_at", { ascending: false }),
      ]);
      if (questions.error || sets.error) throw new Error("Could not load that classwork.");
      return {
        preview: true as const,
        sets: sets.data ?? [],
        set: {
          id: set.data.id,
          title: set.data.title,
          submitted: false,
          markingMessage: null as string | null,
          questions: (questions.data ?? []).map((question) => ({
            id: question.id,
            position: question.position,
            kind: question.kind as ClassworkKind,
            prompt: question.prompt,
            image: question.image,
            choices: Array.isArray(question.choices) ? question.choices.filter((choice): choice is string => typeof choice === "string") : [],
            response: "",
            ink: null as string | null,
            mark: null as ClassworkMark | null,
            note: null as string | null,
          })),
        },
      };
    }
    if (!canPreviewClasswork(context.email) || !id.studentNumber) throw new Error("Classwork is not open yet.");
    const student = await mathStudent(context.supabase, id.studentNumber);
    if (!student) throw new Error("Classwork is not open yet.");
    const sets = await context.supabase.from("classwork_sets").select("id,title,created_at").eq("class_id", student.class_id).order("created_at", { ascending: false });
    if (sets.error) throw new Error("Could not load classwork.");
    const setId = data.setId ?? sets.data?.[0]?.id ?? null;
    if (!setId) return { preview: false as const, sets: sets.data ?? [], set: null };
    const set = (sets.data ?? []).find((row) => row.id === setId);
    if (!set) throw new Error("Could not load that classwork.");
    const questions = await context.supabase.from("classwork_questions").select("id,position,kind,prompt,choices,image").eq("set_id", setId).order("position");
    if (questions.error) throw new Error("Could not load that classwork.");
    let attempt = await context.supabase.from("classwork_attempts").select("id,submitted_at").eq("set_id", setId).eq("student_id", student.id).maybeSingle();
    if (attempt.error) throw new Error("Could not load that classwork.");
    if (!attempt.data) {
      const opened = await context.supabase.from("classwork_attempts").insert({ set_id: setId, student_id: student.id }).select("id,submitted_at").single();
      if (opened.error || !opened.data) throw new Error("Could not open that classwork.");
      attempt = opened;
    }
    const answers = await context.supabase.from("classwork_answers").select("question_id,response,ink,mark,mark_note").eq("attempt_id", attempt.data!.id);
    if (answers.error) throw new Error("Could not load that classwork.");
    const submitted = Boolean(attempt.data?.submitted_at);
    const mapped = (questions.data ?? []).map((question) => {
      const hit = (answers.data ?? []).find((row) => row.question_id === question.id);
      return {
        id: question.id,
        position: question.position,
        kind: question.kind as ClassworkKind,
        prompt: question.prompt,
        image: question.image,
        choices: Array.isArray(question.choices) ? question.choices.filter((choice): choice is string => typeof choice === "string") : [],
        response: hit?.response ?? "",
        ink: hit?.ink ?? null,
        mark: (hit?.mark ?? null) as ClassworkMark | null,
        note: hit?.mark_note ?? null,
      };
    });
    const unmarked = mapped.filter((question) => !question.mark);
    return {
      preview: false as const,
      sets: sets.data ?? [],
      set: {
        id: set.id,
        title: set.title,
        submitted,
        markingMessage: submitted && unmarked.length
          ? classworkUnmarkedReason(unmarked.map((question) => question.note), grokApiKey() ? undefined : AI_KEY_MISSING)
          : null,
        questions: mapped,
      },
    };
  });

export const touchClasswork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ setId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const id = who(context);
    if (id.role !== "student" || !canPreviewClasswork(context.email) || !id.studentNumber) throw new Error("Classwork is not open yet.");
    const student = await mathStudent(context.supabase, id.studentNumber);
    if (!student) throw new Error("Classwork is not open yet.");
    const touched = await context.supabase.from("classwork_attempts").update({ last_activity_at: new Date().toISOString() }).eq("set_id", data.setId).eq("student_id", student.id);
    if (touched.error) throw new Error("Could not record that activity.");
    return { ok: true as const };
  });

export const saveClassworkAnswers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    setId: z.string().uuid(),
    answers: z.array(z.object({
      questionId: z.string().uuid(),
      response: z.string().max(4000).optional(),
      ink: z.string().max(900000).optional(),
    })),
    submit: z.boolean(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const id = who(context);
    if (id.role !== "student" || !canPreviewClasswork(context.email) || !id.studentNumber) throw new Error("Classwork is not open yet.");
    const student = await mathStudent(context.supabase, id.studentNumber);
    if (!student) throw new Error("Classwork is not open yet.");
    let attempt = await context.supabase.from("classwork_attempts").select("id,submitted_at").eq("set_id", data.setId).eq("student_id", student.id).maybeSingle();
    if (attempt.error) throw new Error("Could not save those answers.");
    if (!attempt.data) {
      const opened = await context.supabase.from("classwork_attempts").insert({ set_id: data.setId, student_id: student.id }).select("id,submitted_at").single();
      if (opened.error || !opened.data) throw new Error("Could not save those answers.");
      attempt = opened;
    }
    if (attempt.data?.submitted_at) throw new Error("That classwork is already done.");
    const questions = await context.supabase.from("classwork_questions").select("id,kind").eq("set_id", data.setId);
    if (questions.error) throw new Error("Could not save those answers.");
    const kindById = new Map((questions.data ?? []).map((row) => [row.id, row.kind as ClassworkKind]));
    for (const answer of data.answers) {
      const kind = kindById.get(answer.questionId);
      if (!kind) throw new Error("Could not save those answers.");
      const typed = (answer.response ?? "").trim();
      const ink = answer.ink || null;
      let response = "";
      let storedInk: string | null = null;
      if (kind === "mc") {
        if (typed && !isMcChoice(typed)) throw new Error("Choose A, B, C, or D.");
        response = typed;
      } else if (kind === "short") {
        response = typed;
      } else {
        storedInk = ink;
        response = ink ? "Handwritten" : "";
      }
      const saved = await context.supabase.from("classwork_answers").upsert({
        attempt_id: attempt.data!.id,
        question_id: answer.questionId,
        response,
        ink: storedInk,
      }, { onConflict: "attempt_id,question_id" });
      if (saved.error) throw new Error("Could not save those answers.");
    }
    const now = new Date().toISOString();
    const touched = await context.supabase.from("classwork_attempts").update({
      last_activity_at: now,
      submitted_at: data.submit ? now : null,
    }).eq("id", attempt.data!.id);
    if (touched.error) throw new Error("Could not save those answers.");
    const marking = data.submit ? await markSubmittedClasswork(context, attempt.data!.id) : { message: null };
    return { ok: true as const, marked: marking.message == null && grokApiKey() != null, message: marking.message };
  });

async function recordMarkFailure(context: { supabase: any }, answerId: string, note: string) {
  await context.supabase.rpc("record_classwork_mark_failure", { p_answer_id: answerId, p_note: note });
}

async function markSubmittedClasswork(
  context: { supabase: any },
  attemptId: string,
): Promise<{ message: string | null }> {
  const missing = !grokApiKey();
  const rows = await context.supabase.rpc("classwork_marking_rows", { p_attempt_id: attemptId });
  if (rows.error) {
    await context.supabase.rpc("record_classwork_attempt_mark_failure", { p_attempt_id: attemptId, p_note: MARKING_ROWS_FAILED });
    return { message: MARKING_ROWS_FAILED };
  }
  let message: string | null = missing ? AI_KEY_MISSING : null;
  for (const row of rows.data ?? []) {
    if (!row.answer_id || row.marked_by === "teacher") continue;
    if (missing) {
      await recordMarkFailure(context, row.answer_id, AI_KEY_MISSING);
      continue;
    }
    const marked = await markClassworkAnswer({
      kind: row.kind,
      prompt: row.prompt,
      answer: row.answer,
      response: row.response ?? "",
      choices: Array.isArray(row.choices) ? row.choices.filter((choice: unknown): choice is string => typeof choice === "string") : null,
      questionImage: row.image,
      ink: row.ink,
    });
    if (!marked.ok) {
      message = marked.message;
      await recordMarkFailure(context, row.answer_id, marked.message);
      continue;
    }
    const saved = await context.supabase.rpc("apply_classwork_ai_mark", { p_answer_id: row.answer_id, p_mark: marked.mark, p_note: marked.note });
    if (saved.error) {
      message = "The mark could not be saved.";
      await recordMarkFailure(context, row.answer_id, message);
    }
  }
  return { message };
}

export const markClassworkNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ setId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    mustTeach(context);
    const attempts = await context.supabase.from("classwork_attempts").select("id").eq("set_id", data.setId).not("submitted_at", "is", null);
    if (attempts.error) throw new Error("Could not mark that classwork.");
    let message: string | null = grokApiKey() ? null : AI_KEY_MISSING;
    for (const attempt of attempts.data ?? []) {
      const marked = await markSubmittedClasswork(context, attempt.id);
      if (marked.message) message = marked.message;
    }
    return { ok: message == null, message };
  });
