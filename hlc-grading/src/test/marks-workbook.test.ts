import { marksWorkbook, printSheetNames } from "@/lib/marks-workbook";

describe("marks workbook", () => {
  const classes = [{
    name: "S4A",
    term: "T1",
    paperTitles: ["SQ1a", "Chapter 1 HW1", "SQ1a"],
    students: [
      { name: "Ada", className: "S4A", classNumber: 1, a1: 160.24, a2: 150.5, a3: 40, papers: [8, "A", null] },
      { name: "Bo & Co", className: "S4A", classNumber: 2, a1: null, a2: 90, a3: 100, papers: ["ABS", null, 7.5] },
    ],
  }];

  it("names the class sheet and the paper-score sheet", () => {
    expect(printSheetNames("S4A", "T1")).toEqual({ marks: "S4A T1", scores: "S4A T1 scores" });
  });

  it("keeps only the chosen calculated columns and lists every paper score", () => {
    const text = Buffer.from(marksWorkbook(classes, ["A1", "A3"])).toString("latin1");
    expect(text).toContain('name="S4A T1"');
    expect(text).toContain('name="S4A T1 scores"');
    expect(text).toContain("A1 Score out of 200");
    expect(text).toContain("A3 score out of 200");
    expect(text).not.toContain("A2 score out of 200");
    expect(text).toContain("Name");
    expect(text).toContain("Class number");
    expect(text).toContain("Bo &amp; Co");
    expect(text).toContain(">160.2<");
    expect(text).not.toContain(">150.5<");
    expect(text).toContain("SQ1a (2)");
    expect(text).toContain("Chapter 1 HW1");
    expect(text).toContain(">ABS<");
    expect(text).toContain(">7.5<");
  });
});