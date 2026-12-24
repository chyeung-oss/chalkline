import { describe, expect, it } from "vitest";
import { buildStudentView } from "@/lib/grading.server";
import { buildScoreMap, type Assessment, type Student } from "@/lib/scoring";

describe("student re-quiz progress", () => {
  it("keeps finished and unfinished papers, and leaves a passing paper out", () => {
    const me: Student = { id: "s", student_number: "230101", class_label: "S4A", class_number: 1, name: "Ada" };
    const papers: Assessment[] = [
      { id: "done", kind: "SQ", title: "SQ1a", total: 20, position: 1 },
      { id: "open", kind: "CQ", title: "Chapter 1 CQ", total: 40, position: 2 },
      { id: "pass", kind: "SQ", title: "SQ2a", total: 20, position: 3 },
    ];
    const view = buildStudentView({
      cls: { id: "c", name: "S4A", term: "T1", paper2: true },
      students: [me],
      assessments: papers,
      map: buildScoreMap([
        { assessment_id: "done", student_id: "s", grade: null, score: 4, absent: false, requiz_done: true },
        { assessment_id: "open", student_id: "s", grade: null, score: 10, absent: false, requiz_done: false },
        { assessment_id: "pass", student_id: "s", grade: null, score: 18, absent: false, requiz_done: false },
      ]),
    }, "s", [{ id: "c", label: "S4A T1" }]);
    expect(view.requiz).toEqual([
      { title: "SQ1a", kind: "SQ", pct: 20, done: true },
      { title: "Chapter 1 CQ", kind: "CQ", pct: 25, done: false },
    ]);
  });
});
