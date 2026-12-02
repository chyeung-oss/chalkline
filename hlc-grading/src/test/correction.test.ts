import { describe, expect, it } from "vitest";
import { correctionOutcome, hesTeacherLine, inspectRgba } from "@/lib/correction";
import { classAverageBeside } from "@/lib/scoring";

function canvas(width: number, height: number, paint: (x: number, y: number, data: Uint8Array, offset: number) => void) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      data[offset] = 248;
      data[offset + 1] = 248;
      data[offset + 2] = 248;
      data[offset + 3] = 255;
      paint(x, y, data, offset);
    }
  }
  return data;
}

describe("class average beside a student's score", () => {
  it("shows the class average on the same total as the score", () => {
    expect(classAverageBeside("CQ", 43, (17 / 43) * 100)).toBe("17.0");
    expect(classAverageBeside("HW", null, 72.5)).toBe("72.5%");
    expect(classAverageBeside("SQ", 20, null)).toBeNull();
  });
});

describe("green-pen correction check", () => {
  const due = "2026-12-01";

  it("treats a blank photo and a paper with no green writing as not done", () => {
    const blank = inspectRgba(canvas(80, 80, () => {}), 80, 80);
    expect(blank).toEqual({ blank: true, green: false });

    const original = canvas(120, 80, (x, y, data, offset) => {
      if (y > 20 && y < 24 && x > 10 && x < 90) {
        data[offset] = 20;
        data[offset + 1] = 20;
        data[offset + 2] = 20;
      }
    });
    const paper = inspectRgba(original, 120, 80);
    expect(paper.blank).toBe(false);
    expect(paper.green).toBe(false);

    const corrected = canvas(120, 80, (x, y, data, offset) => {
      if (y > 30 && y < 36 && x > 15 && x < 70) {
        data[offset] = 30;
        data[offset + 1] = 150;
        data[offset + 2] = 40;
      }
    });
    expect(inspectRgba(corrected, 120, 80)).toEqual({ blank: false, green: true });
  });

  it("puts a missing, blank, or unmarked photo on the teacher list and keeps that outcome off the student note", () => {
    expect(correctionOutcome({ due, today: "2026-11-30", photo: null })).toEqual({ detain: false, reason: null, studentNote: null });
    const late = correctionOutcome({ due, today: "2026-12-02", photo: null });
    expect(late.detain).toBe(true);
    expect(late.reason).toBe("no-upload");
    expect(late.studentNote).toBeNull();

    const blank = correctionOutcome({ due, today: "2026-11-30", photo: { blank: true, green: false } });
    expect(blank.reason).toBe("blank");
    expect(blank.studentNote).toContain("blank");
    expect(blank.studentNote).not.toMatch(/detention|HES|留堂/);

    const unmarked = correctionOutcome({ due, today: "2026-11-30", photo: { blank: false, green: false } });
    expect(unmarked.reason).toBe("no-green");
    expect(unmarked.studentNote).toContain("green-pen");
    expect(unmarked.studentNote).not.toMatch(/detention|HES|留堂/);

    const done = correctionOutcome({ due, today: "2026-12-03", photo: { blank: false, green: true } });
    expect(done).toEqual({ detain: false, reason: null, studentNote: "Correction photo saved." });
    expect(hesTeacherLine("no-green")).toContain("HES detention");
  });
});
