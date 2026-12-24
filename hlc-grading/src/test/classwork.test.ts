import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AI_KEY_MISSING, canOpenClassworkDoing, classworkExportHtml, classworkExportText, classworkIdle, classworkResult, grokApiKey, parseGrokMark } from "@/lib/classwork";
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

  it("treats a missing AI key as waiting, and reads a Grok mark", () => {
    expect(grokApiKey({})).toBeNull();
    expect(grokApiKey({ XAI_API_KEY: "  " })).toBeNull();
    expect(AI_KEY_MISSING).toBe("The AI key is not set yet.");
    expect(parseGrokMark('{"mark":"right","note":"Matches the answer."}')).toEqual({ mark: "right", note: "Matches the answer." });
    expect(classworkResult(["right", "right"])).toBe("right");
    expect(classworkResult(["right", "wrong"])).toBe("wrong");
    expect(classworkResult(["right", null])).toBe("waiting");
  });

  it("exports each question, the written work image, the mark, and long-question step comments", () => {
    const text = classworkExportText({
      title: "Lesson 1",
      questions: [
        { position: 1, kind: "mc", prompt: "Question image", response: "Handwritten", mark: "right", note: null, image: "data:image/jpeg;base64,qq", ink: "data:image/png;base64,aa" },
        { position: 2, kind: "long", prompt: "Question image", response: "Handwritten", mark: "partial", note: "Used even numbers. Missed the final line.", image: "data:image/jpeg;base64,ww", ink: "data:image/png;base64,bb" },
      ],
    });
    expect(text).toContain("Question 1");
    expect(text).toContain("Written work: image included");
    expect(text).toContain("Result: Right");
    expect(text).toContain("Question 2");
    expect(text).toContain("Result: Partial");
    expect(text).toContain("Step comments: Used even numbers. Missed the final line.");
    const html = classworkExportHtml({
      title: "Lesson 1",
      questions: [
        { position: 1, kind: "long", image: "data:image/jpeg;base64,qq", ink: "data:image/png;base64,aa", mark: "partial", note: "Missed the final line." },
      ],
    });
    expect(html).toContain("data:image/png;base64,aa");
    expect(html).toContain("Result: Partial");
    expect(html).toContain("Step comments: Missed the final line.");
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
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).toContain("Question image");
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).not.toContain("aria-label={`Question ${index + 1}`}");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("WritingPad");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).not.toContain("<Textarea value={draft");
  });

  it("lets the teacher and the later student page look back at previous classwork", () => {
    expect(readFileSync("src/routes/_authenticated/classwork/index.tsx", "utf8")).toContain("Previous classwork");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("Previous classwork");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("Export result");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("Step comments:");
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
  });
});
