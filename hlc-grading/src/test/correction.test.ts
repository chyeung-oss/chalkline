import { describe, expect, it } from "vitest";
import { decode as decodeJpeg, encode as encodeJpeg } from "jpeg-js";
import { CORRECTION_APPROVED, CORRECTION_EXCUSED, CORRECTION_NOT_SUBMITTED, CORRECTION_REJECTED, CORRECTION_SAVED, CORRECTION_SEEN, CORRECTION_SUBMITTED, correctionOutcome, correctionPaperStatus, correctionStudentLine, groupDetention, hesTeacherLine, inspectRgba, photoFromVerdict, reviewMark, smallCorrectionPreview, storedMark } from "@/lib/correction";
import { classAverageBeside, isTestKind } from "@/lib/scoring";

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

function line(data: Uint8Array, width: number, height: number, x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
        stroke(data, (yy * width + xx) * 4, r, g, b);
      }
    }
  }
}

describe("correction photo check", () => {
  const due = "2026-12-01";
  const hidden = /green|pen|ink|colour|color|detention|HES|留堂/i;

  it("accepts a page of ticks and marks only a cross, a semi-tick, or brackets", () => {
    expect(inspectRgba(canvas(80, 80, () => {}), 80, 80).verdict).toBe("blank");

    const original = canvas(160, 120, () => {});
    line(original, 160, 120, 10, 24, 110, 24, 20, 20, 20);
    expect(inspectRgba(original, 160, 120).verdict).toBe("unmarked");

    const ticks = canvas(180, 160, () => {});
    line(ticks, 180, 160, 30, 120, 100, 40, 180, 30, 30);
    const ticked = inspectRgba(ticks, 180, 160);
    expect(ticked).toEqual({ blank: false, accepted: true, verdict: "done" });
    expect(reviewMark(ticked)).toBe("green");

    const crossed = canvas(180, 160, () => {});
    line(crossed, 180, 160, 40, 40, 95, 95, 180, 30, 30);
    line(crossed, 180, 160, 40, 95, 95, 40, 180, 30, 30);
    expect(inspectRgba(crossed, 180, 160).verdict).toBe("not-corrected");
    expect(reviewMark(inspectRgba(crossed, 180, 160))).toBe("red");

    const corrected = canvas(180, 160, () => {});
    line(corrected, 180, 160, 40, 40, 95, 95, 180, 30, 30);
    line(corrected, 180, 160, 40, 95, 95, 40, 180, 30, 30);
    line(corrected, 180, 160, 110, 70, 160, 85, 30, 150, 40);
    expect(inspectRgba(corrected, 180, 160).verdict).toBe("done");

    const partial = canvas(240, 170, () => {});
    line(partial, 240, 170, 20, 20, 60, 60, 180, 30, 30);
    line(partial, 240, 170, 20, 60, 60, 20, 180, 30, 30);
    line(partial, 240, 170, 170, 30, 215, 75, 180, 30, 30);
    line(partial, 240, 170, 170, 75, 215, 30, 180, 30, 30);
    line(partial, 240, 170, 70, 40, 120, 55, 30, 150, 40);
    expect(inspectRgba(partial, 240, 170).verdict).toBe("partial");
    expect(reviewMark(inspectRgba(partial, 240, 170))).toBe("yellow");

    const semi = canvas(220, 180, () => {});
    line(semi, 220, 180, 40, 30, 48, 42, 180, 30, 30);
    line(semi, 220, 180, 48, 42, 58, 30, 180, 30, 30);
    expect(inspectRgba(semi, 220, 180).verdict).toBe("not-corrected");

    const bracket = canvas(180, 170, () => {});
    line(bracket, 180, 170, 28, 20, 28, 120, 180, 30, 30);
    line(bracket, 180, 170, 28, 20, 46, 20, 180, 30, 30);
    line(bracket, 180, 170, 28, 120, 46, 120, 180, 30, 30);
    expect(inspectRgba(bracket, 180, 170).verdict).toBe("not-corrected");
  });

  it("tells the student only that the correction was not accepted", () => {
    expect(correctionOutcome({ due, today: "2026-11-30", photo: null })).toEqual({ detain: false, reason: null, studentNote: null });
    const late = correctionOutcome({ due, today: "2026-12-02", photo: null });
    expect(late.detain).toBe(true);
    expect(late.reason).toBe("no-upload");
    expect(late.studentNote).toBeNull();
    expect(correctionOutcome({ due, today: "2026-12-02", photo: null, excused: true })).toEqual({ detain: false, reason: null, studentNote: null });
    expect(correctionOutcome({ due, today: "2026-12-02", photo: { blank: false, accepted: false, verdict: "not-corrected" }, excused: true })).toEqual({ detain: false, reason: null, studentNote: null });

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
    expect(photoFromVerdict("done")).toEqual({ blank: false, accepted: true, verdict: "done" });
    expect(photoFromVerdict("partial")).toEqual({ blank: false, accepted: true, verdict: "partial" });
    expect(photoFromVerdict("blank")).toEqual({ blank: true, accepted: false, verdict: "blank" });
    expect(photoFromVerdict(null)).toBeNull();
    expect(storedMark("yellow", "done")).toBe("yellow");
    expect(storedMark(null, "done")).toBe("green");
    expect(storedMark(null, null)).toBe("red");
    const wide = new Uint8Array(900 * 200 * 4);
    wide.fill(240);
    const jpeg = encodeJpeg({ data: wide, width: 900, height: 200 }, 80);
    const preview = smallCorrectionPreview(jpeg.data instanceof Uint8Array ? jpeg.data : new Uint8Array(jpeg.data));
    expect(preview?.mime).toBe("image/jpeg");
    const fitted = decodeJpeg(Buffer.from(preview!.image, "base64"));
    expect(Math.max(fitted.width, fitted.height)).toBeLessThanOrEqual(480);
    expect(fitted.width).toBeGreaterThan(200);
    expect(correctionPaperStatus([])).toBeNull();
    expect(correctionPaperStatus([{ mark: "yellow", approved: true }])).toBe("approved");
    expect(correctionPaperStatus([{ mark: "green", approved: false }])).toBe("redo");
    expect(correctionPaperStatus([{ mark: "green", approved: true }, { mark: "red", approved: false }])).toBe("redo");
    expect(correctionPaperStatus([{ mark: "green", approved: true }])).toBe("approved");
    expect(correctionStudentLine(null)).toBe(CORRECTION_NOT_SUBMITTED);
    expect(correctionStudentLine("redo")).toBe(CORRECTION_SUBMITTED);
    expect(correctionStudentLine("approved")).toBe(CORRECTION_SEEN);
    expect(correctionStudentLine("excused")).toBe(CORRECTION_EXCUSED);
    expect(CORRECTION_EXCUSED).toBe("No correction needed.");
    expect(CORRECTION_EXCUSED).not.toMatch(/submitted|green|yellow|red|detention|ink|pen|colour|color/i);
    expect(CORRECTION_SUBMITTED).toBe("Submitted");
    expect(CORRECTION_SEEN).toBe("Submitted and seen");
    expect(`${CORRECTION_NOT_SUBMITTED} ${CORRECTION_SUBMITTED} ${CORRECTION_SEEN}`).not.toMatch(/detention|yellow|ink|pen|colour|color/i);
    expect(`${CORRECTION_APPROVED} ${CORRECTION_REJECTED}`).not.toMatch(/yellow|ink|pen|colour|color/i);
  });

  it("keeps one detention row per student and leaves homework out of corrections", () => {
    expect(isTestKind("HW")).toBe(false);
    expect(isTestKind("DAILY")).toBe(false);
    for (const kind of ["SQ", "CQ", "TERM", "MOCK", "FINAL1", "FINAL2"] as const) expect(isTestKind(kind)).toBe(true);
    const line = "The deadline passed with no correction photo. This student will be put in HES detention.";
    const grouped = groupDetention([
      { studentId: "b", name: "Bea", classNumber: 2, assessmentId: "sq", title: "SQ 1", due: "2026-10-01", line },
      { studentId: "a", name: "Ada", classNumber: 1, assessmentId: "cq", title: "CQ 2", due: "2026-10-02", line },
      { studentId: "a", name: "Ada", classNumber: 1, assessmentId: "term", title: "Term test", due: "2026-11-01", line: "The correction photo is blank. This student will be put in HES detention." },
    ]);
    expect(grouped.map((row) => row.name)).toEqual(["Ada", "Bea"]);
    expect(grouped[0]?.papers.map((paper) => paper.title)).toEqual(["CQ 2", "Term test"]);
    expect(new Set(grouped.map((row) => row.name)).size).toBe(grouped.length);
  });
});
