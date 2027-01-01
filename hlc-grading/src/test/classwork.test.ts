import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addClassworkQuestion, AI_KEY_MISSING, canAddClassworkQuestion, canOpenClassworkDoing, canRemoveClassworkQuestion, CLASSWORK_QUESTION_MAX, CLASSWORK_QUESTION_MIN, CLASSWORK_QUESTION_START, classworkExportHtml, classworkExportText, classworkFailureText, classworkIdle, classworkMarkWord, classworkResult, classworkResultNote, GROK_MARK_FAILED, GROK_MARK_UNREADABLE, GROK_UNREACHABLE, grokApiKey, MARK_NOT_FINISHED, MARKING_ROWS_FAILED, parseGrokMark, removeClassworkQuestion, startClassworkQuestions } from "@/lib/classwork";
import { markClassworkAnswer } from "@/lib/classwork-mark";
import { coalescedClients, inkPoint, inkPoints, predictedClients } from "@/lib/ink";

describe("classwork", () => {
  it("keeps classwork closed to real students and open to the teacher and the Math tester", () => {
    expect(canOpenClassworkDoing("teacher", "chyeung@hlc.edu.hk")).toBe(true);
    expect(canOpenClassworkDoing("student", "math@hlc.edu.hk")).toBe(true);
    expect(canOpenClassworkDoing("student", "1@hlc.edu.hk")).toBe(false);
    const layout = readFileSync("src/routes/_authenticated/route.tsx", "utf8");
    const studentStart = layout.indexOf('{ to: "/dashboard", label: "My dashboard" }');
    const studentLinks = layout.slice(studentStart, layout.indexOf('{ to: "/requiz", label: "Quizzes" }', studentStart) + 40);
    expect(layout).toContain('{ to: "/classwork", label: "Classwork" }');
    expect(studentLinks).toContain("My dashboard");
    expect(studentLinks).not.toContain("Classwork");
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).toContain('role !== "teacher"');
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("canOpenClassworkDoing");
    expect(readFileSync("src/routes/index.tsx", "utf8")).toContain("classworkHome");
  });

  it("marks a student idle after 3 minutes with no tap or typing", () => {
    const opened = "2026-12-24T04:00:00.000Z";
    expect(classworkIdle(opened, opened, null, Date.parse(opened) + 3 * 60 * 1000)).toBe(true);
    expect(classworkIdle(opened, opened, null, Date.parse(opened) + 2 * 60 * 1000)).toBe(false);
    expect(classworkIdle(opened, opened, "2026-12-24T04:01:00.000Z", Date.parse(opened) + 10 * 60 * 1000)).toBe(false);
    expect(classworkIdle(null, null, null)).toBe(false);
  });

  it("treats a missing AI key as unmarked with a reason, and reads a Grok mark", () => {
    expect(grokApiKey({})).toBeNull();
    expect(grokApiKey({ XAI_API_KEY: "  " })).toBeNull();
    expect(AI_KEY_MISSING).toBe("The AI key is not set yet.");
    expect(parseGrokMark('{"mark":"right","note":"Matches the answer."}')).toEqual({ mark: "right", note: "Matches the answer." });
    expect(classworkResult(["right", "right"])).toBe("right");
    expect(classworkResult(["right", "wrong"])).toBe("wrong");
    expect(classworkResult(["right", null])).toBe("waiting");
    expect(classworkMarkWord(null)).toBe("Not marked");
    expect(classworkResultNote("wrong", "Chose D. The answer is C.")).toBe("What was wrong: Chose D. The answer is C.");
    expect(classworkResultNote("partial", "Missed the final line.")).toBe("What was incomplete: Missed the final line.");
    expect(classworkResultNote("wrong", "")).toBe("What was wrong: This answer is wrong.");
    expect(classworkResultNote("partial", null)).toBe("What was incomplete: This answer is incomplete.");
    expect(classworkResultNote(null, null)).toBe(MARK_NOT_FINISHED);
    expect(classworkResultNote(null, AI_KEY_MISSING)).toBe(AI_KEY_MISSING);
    expect(classworkFailureText("Bearer secret-value and xai-abc123")).toBe("Bearer [removed] and [removed]");
  });

  it("exports each question, the written work image, the mark, and long-question step comments", () => {
    const text = classworkExportText({
      title: "Lesson 1",
      questions: [
        { position: 1, kind: "mc", prompt: "Question image", response: "A", mark: "right", note: null, image: "data:image/jpeg;base64,qq", ink: null },
        { position: 2, kind: "long", prompt: "Question image", response: "Handwritten", mark: "partial", note: "Used even numbers. Missed the final line.", image: "data:image/jpeg;base64,ww", ink: "data:image/png;base64,bb" },
      ],
    });
    expect(text).toContain("Question 1");
    expect(text).toContain("Your answer: A");
    expect(text).toContain("Result: Right");
    expect(text).toContain("Question 2");
    expect(text).toContain("Written work: image included");
    expect(text).toContain("Result: Partial");
    expect(text).toContain("What was incomplete: Used even numbers. Missed the final line.");
    const html = classworkExportHtml({
      title: "Lesson 1",
      questions: [
        { position: 1, kind: "mc", image: "data:image/jpeg;base64,qq", response: "A", mark: "right", note: null },
        { position: 2, kind: "long", image: "data:image/jpeg;base64,ww", ink: "data:image/png;base64,aa", mark: "partial", note: "Missed the final line." },
      ],
    });
    expect(html).toContain("Your answer: A");
    expect(html).toContain("data:image/png;base64,aa");
    expect(html).toContain("Result: Partial");
    expect(html).toContain("What was incomplete: Missed the final line.");
  });

  it("keeps handwriting inside the writing area and uses coalesced and predicted points", () => {
    const rect = { left: 10, top: 20, width: 720, height: 360 };
    expect(inkPoint(10, 20, rect)).toEqual({ x: 0, y: 0 });
    expect(inkPoint(9, 20, rect)).toBeNull();
    expect(inkPoint(731, 20, rect)).toBeNull();
    expect(inkPoints([{ clientX: 10, clientY: 20 }, { clientX: 9, clientY: 20 }, { clientX: 20, clientY: 30 }], rect)).toEqual([{ x: 0, y: 0 }]);
    expect(coalescedClients({ clientX: 1, clientY: 2, getCoalescedEvents: () => [{ clientX: 3, clientY: 4 }, { clientX: 5, clientY: 6 }] })).toEqual([{ clientX: 3, clientY: 4 }, { clientX: 5, clientY: 6 }]);
    expect(predictedClients({ getPredictedEvents: () => [{ clientX: 7, clientY: 8 }] })).toEqual([{ clientX: 7, clientY: 8 }]);
    const pad = readFileSync("src/components/writing-pad.tsx", "utf8");
    const ink = readFileSync("src/lib/ink.ts", "utf8");
    const move = pad.slice(pad.indexOf("function onPointerMove"), pad.indexOf("function finish"));
    expect(pad).toContain("onPointerMove");
    expect(pad).toContain("coalescedClients");
    expect(pad).toContain("predictedClients");
    expect(ink).toContain("getCoalescedEvents");
    expect(ink).toContain("getPredictedEvents");
    expect(move).not.toContain("onInk");
    expect(move).not.toContain("setDraft");
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).toContain("ClassworkQuestions");
    expect(readFileSync("src/components/classwork-questions.tsx", "utf8")).toContain("Question image");
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).not.toContain("aria-label={`Question ${index + 1}`}");
    expect(readFileSync("src/components/classwork-questions.tsx", "utf8")).not.toContain("aria-label={`Question ${index + 1}`}");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("WritingPad");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("McChoices");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("ShortAnswer");
    expect(readFileSync("src/components/writing-pad.tsx", "utf8")).toContain("Undo");
    expect(readFileSync("src/components/writing-pad.tsx", "utf8")).toContain("Erase");
    expect(readFileSync("src/components/math-keyboard.tsx", "utf8")).toContain("Square root");
    expect(readFileSync("src/components/math-keyboard.tsx", "utf8")).toContain("Power");
  });

  it("lets the teacher and the later student page look back at previous classwork", () => {
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).toContain("Previous classwork");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("Previous classwork");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("Export result");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("classworkResultNote");
    expect(readFileSync("src/lib/classwork.ts", "utf8")).toContain("What was wrong:");
  });

  it("starts classwork with one question and keeps at least one", () => {
    expect(CLASSWORK_QUESTION_START).toBe(1);
    expect(CLASSWORK_QUESTION_MIN).toBe(1);
    expect(startClassworkQuestions()).toHaveLength(1);
    const one = startClassworkQuestions();
    expect(canRemoveClassworkQuestion(one.length)).toBe(false);
    expect(removeClassworkQuestion(one, 0)).toHaveLength(1);
    const two = addClassworkQuestion(one);
    expect(two).toHaveLength(2);
    expect(canRemoveClassworkQuestion(two.length)).toBe(true);
    expect(removeClassworkQuestion(two, 1)).toHaveLength(1);
    let many = startClassworkQuestions();
    while (canAddClassworkQuestion(many.length)) many = addClassworkQuestion(many);
    expect(many).toHaveLength(CLASSWORK_QUESTION_MAX);
    expect(addClassworkQuestion(many)).toHaveLength(CLASSWORK_QUESTION_MAX);
    const page = readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8");
    const form = readFileSync("src/components/classwork-questions.tsx", "utf8");
    expect(page).toContain("startClassworkQuestions");
    expect(page).not.toContain("CLASSWORK_QUESTION_COUNT");
    expect(form).toContain("Add question");
    expect(form).toContain("Delete question");
    expect(form).toContain("min-h-11");
    expect(readFileSync("src/lib/classwork.ts", "utf8")).not.toContain("CLASSWORK_QUESTION_COUNT");
    expect(readFileSync("src/lib/classwork.functions.ts", "utf8")).toContain("CLASSWORK_QUESTION_MIN");
    expect(readFileSync("src/lib/classwork.functions.ts", "utf8")).toContain("CLASSWORK_QUESTION_MAX");
  });

  it("marks with Grok and does not write scores", () => {
    const mark = readFileSync("src/lib/classwork-mark.ts", "utf8");
    const source = readFileSync("src/lib/classwork.functions.ts", "utf8");
    const migration = readFileSync("supabase/migrations/20261224124500_classwork.sql", "utf8");
    expect(mark).toContain("https://api.grok.com/v1/responses");
    expect(mark).toContain("grok-4.7");
    expect(readFileSync("src/lib/classwork.ts", "utf8")).toContain("XAI_API_KEY");
    expect(source).not.toContain("from(\"scores\")");
    expect(migration).not.toMatch(/update\s+public\.scores/i);
    expect(migration).toContain("classwork_keys");
    expect(readFileSync("supabase/migrations/20261224131500_handwritten_classwork.sql", "utf8")).toContain("add column if not exists image");
    expect(readFileSync("supabase/migrations/20261224131500_handwritten_classwork.sql", "utf8")).not.toMatch(/update\s+public\.scores/i);
    expect(source).toContain("record_classwork_mark_failure");
    expect(source).toContain("record_classwork_attempt_mark_failure");
    expect(source).toContain("MARKING_ROWS_FAILED");
    expect(source).toContain("That classwork is already done.");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("markingMessage");
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).toContain("markingMessage");
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).toContain("setClassworkMark");
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).not.toContain("Waiting");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).not.toContain("Waiting");
    expect(readFileSync("supabase/migrations/20270101030000_classwork_mark_failure.sql", "utf8")).toContain("record_classwork_mark_failure");
    expect(readFileSync("supabase/migrations/20270101030000_classwork_mark_failure.sql", "utf8")).not.toMatch(/update\s+public\.scores/i);
  });
});

describe("classwork Grok marking", () => {
  const originalKey = process.env["XAI_API_KEY"];

  afterEach(() => {
    if (originalKey === undefined) delete process.env["XAI_API_KEY"];
    else process.env["XAI_API_KEY"] = originalKey;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns a missing-key reason without calling Grok", async () => {
    delete process.env["XAI_API_KEY"];
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(markClassworkAnswer({ kind: "mc", prompt: "Q", answer: "C", response: "D" })).resolves.toEqual({ ok: false, message: AI_KEY_MISSING });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns Right or Wrong with a note, and a safe failure when Grok fails", async () => {
    process.env["XAI_API_KEY"] = "test-key";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      output: [{ content: [{ text: '{"mark":"wrong","note":"Chose D. The answer is C."}' }] }],
    }), { status: 200 })));
    await expect(markClassworkAnswer({ kind: "mc", prompt: "Q", answer: "C", response: "D" })).resolves.toEqual({
      ok: true,
      mark: "wrong",
      note: "Chose D. The answer is C.",
    });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 503 })));
    await expect(markClassworkAnswer({ kind: "short", prompt: "Q", answer: "5", response: "-5" })).resolves.toEqual({
      ok: false,
      message: `${GROK_MARK_FAILED} (503)`,
    });

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ output: [] }), { status: 200 })));
    await expect(markClassworkAnswer({ kind: "short", prompt: "Q", answer: "5", response: "-5" })).resolves.toEqual({
      ok: false,
      message: GROK_MARK_UNREADABLE,
    });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network"); }));
    await expect(markClassworkAnswer({ kind: "long", prompt: "Q", answer: "steps", response: "Handwritten" })).resolves.toEqual({
      ok: false,
      message: GROK_UNREACHABLE,
    });
    expect(MARKING_ROWS_FAILED).toBe("The marking answers could not be loaded.");
  });
});
