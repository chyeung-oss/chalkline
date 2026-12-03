import { describe, expect, it } from "vitest";
import { DASHBOARD_PAPER_GROUPS, PAPER_GROUPS, paperGroup, togglePaper, visiblePapers } from "@/lib/paper-filter";

const papers = [
  { id: "hw", group: "homework" as const, pct: 90, average: null, top3: false },
  { id: "hw-abs", group: "homework" as const, pct: "ABS" as const, average: null, top3: false },
  { id: "hw-blank", group: "homework" as const, pct: null, average: 70, top3: false },
  { id: "cq", group: "cq" as const, pct: 80, average: 70, top3: true },
  { id: "sq-fail", group: "sq" as const, pct: 40, average: 55, top3: false },
  { id: "sq-low", group: "sq" as const, pct: 48, average: 40, top3: false },
  { id: "abs", group: "cq" as const, pct: "ABS" as const, average: 60, top3: false },
  { id: "blank", group: "exam" as const, pct: null, average: 50, top3: false },
  { id: "other", group: "other" as const, pct: 30, average: null, top3: true },
];

describe("paper filter", () => {
  it("sorts each category into a group", () => {
    expect(paperGroup("CQ")).toBe("cq");
    expect(paperGroup("SQ")).toBe("sq");
    expect(paperGroup("DAILY")).toBe("other");
    expect(paperGroup("TERM")).toBe("exam");
    expect(paperGroup("MOCK")).toBe("exam");
    expect(paperGroup("FINAL1")).toBe("exam");
    expect(paperGroup("FINAL2")).toBe("exam");
    expect(paperGroup("HW")).toBe("homework");
  });

  it("treats an empty choice as every paper, including homework", () => {
    expect(visiblePapers(papers, []).map((paper) => paper.id)).toEqual(["hw", "hw-abs", "hw-blank", "cq", "sq-fail", "sq-low", "abs", "blank", "other"]);
  });

  it("keeps the chosen groups and leaves homework out", () => {
    expect(visiblePapers(papers, ["cq", "exam"]).map((paper) => paper.id)).toEqual(["cq", "abs", "blank"]);
  });

  it("offers one Homework choice beside the other groups, not a filter per paper", () => {
    expect(DASHBOARD_PAPER_GROUPS.map((group) => group.label)).toEqual([
      "Homework",
      "Chapter Quiz (CQ)",
      "Section Quiz (SQ)",
      "Tests and Exams",
    ]);
    expect(PAPER_GROUPS.map((group) => group.label)).toEqual(["Chapter Quiz (CQ)", "Section Quiz (SQ)", "Tests and Exams"]);
    expect(DASHBOARD_PAPER_GROUPS.some((group) => group.label.includes("Chapter 1"))).toBe(false);
  });

  it("shows only homework, including an absence and a blank", () => {
    expect(visiblePapers(papers, ["homework"]).map((paper) => paper.id)).toEqual(["hw", "hw-abs", "hw-blank"]);
    expect(visiblePapers(papers, ["homework"], "failed").map((paper) => paper.id)).toEqual(["hw", "hw-abs", "hw-blank"]);
  });

  it("ignores a choice that is not a group", () => {
    expect(visiblePapers(papers, ["Chapter 1 CQ"])).toEqual(papers);
    expect(visiblePapers(papers, ["Chapter 1 HW1"])).toEqual(papers);
  });

  it("keeps papers under the class mean", () => {
    expect(visiblePapers(papers, [], "below-mean").map((paper) => paper.id)).toEqual(["sq-fail"]);
  });

  it("keeps papers under 50 percent and leaves out absences", () => {
    expect(visiblePapers(papers, [], "failed").map((paper) => paper.id)).toEqual(["sq-fail", "sq-low", "other"]);
  });

  it("keeps quizzes where the student is in the top 3", () => {
    expect(visiblePapers(papers, [], "top3").map((paper) => paper.id)).toEqual(["cq", "other"]);
  });

  it("combines a group with the top 3 view", () => {
    expect(visiblePapers(papers, ["sq", "cq"], "top3").map((paper) => paper.id)).toEqual(["cq"]);
  });

  it("returns to every paper when the last group is cleared", () => {
    expect(togglePaper(["cq"], "cq")).toEqual([]);
    expect(togglePaper(["cq"], "sq")).toEqual(["cq", "sq"]);
  });
});
