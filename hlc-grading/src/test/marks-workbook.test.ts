import { marksWorkbook } from "@/lib/marks-workbook";

describe("marks workbook", () => {
  const rows = [
    { classNumber: 2, name: "Bo & Co", a1: 160.24, a2: null, a3: 100 },
    { classNumber: 1, name: "Ada", a1: 80, a2: 150.5, a3: 40 },
  ];

  it("includes only the parts the teacher chose, each out of 200", () => {
    const text = Buffer.from(marksWorkbook(rows, ["A1", "A3"])).toString("latin1");
    expect(text).toContain("A1 out of 200");
    expect(text).toContain("A3 out of 200");
    expect(text).not.toContain("A2 out of 200");
    expect(text).toContain("Bo &amp; Co");
    expect(text).toContain(">160.2<");
    expect(text).toContain(">80<");
    expect(text).not.toContain(">150.5<");
    expect(text).not.toContain(">0<");
  });
});