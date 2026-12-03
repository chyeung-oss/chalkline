import { describe, expect, it } from "vitest";
import { CORRECTION_APPROVED, CORRECTION_REJECTED, CORRECTION_SAVED, correctionOutcome, correctionPaperStatus, correctionStudentLine, hesTeacherLine, inspectRgba, reviewMark } from "@/lib/correction";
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

function stroke(data: Uint8Array, offset: number, r: number, g: number, b: number) {
  data[offset] = r;
  data[offset + 1] = g;
  data[offset + 2] = b;
}

function ring(data: Uint8Array, width: number, cx: number, cy: number, radius: number, r: number, g: number, b: number) {
  for (let y = cy - radius - 2; y <= cy + radius + 2; y++) {
    for (let x = cx - radius - 2; x <= cx + radius + 2; x++) {
      const distance = Math.hypot(x - cx, y - cy);
      if (distance > radius - 1.6 && distance < radius + 1.6) stroke(data, (y * width + x) * 4, r, g, b);
    }
  }
}

describe("correction photo check", () => {
  const due = "2026-12-01";
  const hidden = /green|pen|ink|colour|color|detention|HES|留堂/i;

  it("rejects a blank page, the unmarked original, and writing that misses the marked mistakes", () => {
    expect(inspectRgba(canvas(80, 80, () => {}), 80, 80).verdict).toBe("blank");

    const original = canvas(160, 120, (x, y, data, offset) => {
      if (y > 20 && y < 28 && x > 10 && x < 110) stroke(data, offset, 20, 20, 20);
    });
    expect(inspectRgba(original, 160, 120).verdict).toBe("unmarked");

    const aside = canvas(160, 120, (x, y, data, offset) => {
      if (y > 20 && y < 28 && x > 10 && x < 40) stroke(data, offset, 180, 30, 30);
      if (y > 90 && y < 102 && x > 110 && x < 150) stroke(data, offset, 30, 150, 40);
    });
    expect(inspectRgba(aside, 160, 120).verdict).toBe("not-corrected");

    const done = canvas(160, 120, (x, y, data, offset) => {
      if (y > 40 && y < 48 && x > 12 && x < 90) stroke(data, offset, 20, 20, 20);
      if (y > 52 && y < 64 && x > 20 && x < 70) stroke(data, offset, 180, 30, 30);
      if (y > 66 && y < 78 && x > 24 && x < 80) stroke(data, offset, 30, 150, 40);
    });
    expect(inspectRgba(done, 160, 120)).toEqual({ blank: false, accepted: true, verdict: "done" });

    const partial = canvas(180, 140, (x, y, data, offset) => {
      if (y > 20 && y < 32 && x > 15 && x < 70) stroke(data, offset, 180, 30, 30);
      if (y > 34 && y < 46 && x > 18 && x < 68) stroke(data, offset, 30, 150, 40);
      if (y > 90 && y < 102 && x > 110 && x < 165) stroke(data, offset, 180, 30, 30);
    });
    expect(inspectRgba(partial, 180, 140).verdict).toBe("partial");

    const complete = canvas(200, 160, (x, y, data, offset) => {
      if (y > 20 && y < 24 && x > 16 && x < 48) stroke(data, offset, 180, 30, 30);
      if (x > 28 && x < 32 && y > 14 && y < 40) stroke(data, offset, 180, 30, 30);
      ring(data, 200, 120, 80, 12, 180, 30, 30);
      if (y > 96 && y < 114 && x > 96 && x < 150 && (x + y) % 2 === 0) stroke(data, offset, 30, 150, 40);
    });
    expect(inspectRgba(complete, 200, 160).verdict).toBe("done");
    expect(reviewMark(inspectRgba(complete, 200, 160))).toBe("green");
    expect(reviewMark(inspectRgba(partial, 180, 140))).toBe("yellow");
  });

  it("tells the student only that the correction was not accepted", () => {
    expect(correctionOutcome({ due, today: "2026-11-30", photo: null })).toEqual({ detain: false, reason: null, studentNote: null });
    const late = correctionOutcome({ due, today: "2026-12-02", photo: null });
    expect(late.detain).toBe(true);
    expect(late.reason).toBe("no-upload");
    expect(late.studentNote).toBeNull();

    for (const verdict of ["blank", "unmarked", "not-corrected"] as const) {
      const outcome = correctionOutcome({ due, today: "2026-11-30", photo: { blank: verdict === "blank", accepted: false, verdict } });
      expect(outcome.studentNote).toBe(CORRECTION_REJECTED);
      expect(outcome.studentNote).not.toMatch(hidden);
      expect(outcome.reason).toBe(verdict);
      expect(hesTeacherLine(outcome.reason!)).toContain("HES detention");
    }

    const saved = correctionOutcome({ due, today: "2026-12-03", photo: { blank: false, accepted: true, verdict: "done" } });
    expect(saved).toEqual({ detain: false, reason: null, studentNote: CORRECTION_SAVED });
    expect(saved.studentNote).not.toMatch(hidden);
  });

  it("lets the teacher mark a page and tells the student only whether it is approved", () => {
    expect(reviewMark({ blank: true, accepted: false, verdict: "blank" })).toBe("red");
    expect(reviewMark({ blank: false, accepted: false, verdict: "unmarked" })).toBe("red");
    expect(reviewMark({ blank: false, accepted: false, verdict: "not-corrected" })).toBe("red");
    expect(reviewMark({ blank: false, accepted: true, verdict: "partial" })).toBe("yellow");
    expect(reviewMark({ blank: false, accepted: true, verdict: "done" })).toBe("green");
    expect(correctionPaperStatus([])).toBeNull();
    expect(correctionPaperStatus([{ mark: "yellow", approved: true }])).toBe("approved");
    expect(correctionPaperStatus([{ mark: "green", approved: false }])).toBe("redo");
    expect(correctionPaperStatus([{ mark: "green", approved: true }, { mark: "red", approved: false }])).toBe("redo");
    expect(correctionPaperStatus([{ mark: "green", approved: true }])).toBe("approved");
    expect(correctionStudentLine("approved")).toBe(CORRECTION_APPROVED);
    expect(correctionStudentLine("redo")).toBe(CORRECTION_REJECTED);
    expect(`${CORRECTION_APPROVED} ${CORRECTION_REJECTED}`).not.toMatch(/yellow|ink|pen|colour|color/i);
  });
});
