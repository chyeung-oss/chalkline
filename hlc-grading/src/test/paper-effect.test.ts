import { describe, expect, it } from "vitest";
import { paperScoreEffect, percentScoreEffect, rankingScoreEffect } from "@/lib/paper-effect";
import { portraitStepPercent } from "@/lib/portrait-progress";

describe("paper score effects", () => {
  it("glows at 90% or more and gives a full mark a colorful glow, including homework A", () => {
    expect(paperScoreEffect({ kind: "SQ", absent: false, grade: null, score: 90, total: 100 })).toBe("glow");
    expect(paperScoreEffect({ kind: "CQ", absent: false, grade: null, score: 20, total: 20 })).toBe("full");
    expect(paperScoreEffect({ kind: "HW", absent: false, grade: "A", score: null, total: null })).toBe("full");
    expect(paperScoreEffect({ kind: "HW", absent: false, grade: "A-", score: null, total: null })).toBe("glow");
  });

  it("marks a score under 50% red, and leaves 50% plain", () => {
    expect(paperScoreEffect({ kind: "SQ", absent: false, grade: null, score: 49, total: 100 })).toBe("low");
    expect(paperScoreEffect({ kind: "SQ", absent: false, grade: null, score: 50, total: 100 })).toBeNull();
    expect(paperScoreEffect({ kind: "HW", absent: false, grade: "C", score: null, total: null })).toBe("low");
    expect(paperScoreEffect({ kind: "HW", absent: false, grade: "C+", score: null, total: null })).toBeNull();
  });

  it("uses the same glow and red rules for a report-card part out of 200 and a shown percentage", () => {
    expect(rankingScoreEffect(180)).toBe("glow");
    expect(rankingScoreEffect(200)).toBe("full");
    expect(rankingScoreEffect(99.9)).toBe("low");
    expect(rankingScoreEffect(100)).toBeNull();
    expect(rankingScoreEffect(null)).toBeNull();
    expect(percentScoreEffect(90)).toBe("glow");
    expect(percentScoreEffect(100)).toBe("full");
    expect(percentScoreEffect(49)).toBe("low");
    expect(percentScoreEffect(50)).toBeNull();
  });

  it("does not glow or turn red for ABS, blank, or a missing mark", () => {
    expect(paperScoreEffect({ kind: "SQ", absent: true, grade: null, score: null, total: 100 })).toBeNull();
    expect(paperScoreEffect({ kind: "SQ", absent: false, grade: null, score: null, total: 100 })).toBeNull();
    expect(paperScoreEffect({ kind: "HW", absent: false, grade: null, score: null, total: null })).toBeNull();
    expect(paperScoreEffect({ kind: "HW", absent: true, grade: "A", score: null, total: null })).toBeNull();
    expect(paperScoreEffect({ kind: "SQ", absent: true, grade: null, score: 10, total: 100 })).toBeNull();
  });
});

describe("portrait save steps", () => {
  it("does not reach 100% until the picture is saved", () => {
    expect(portraitStepPercent("photo-ready")).toBe(25);
    expect(portraitStepPercent("sending")).toBe(50);
    expect(portraitStepPercent("generating")).toBe(75);
    expect(portraitStepPercent("saving")).toBe(90);
    expect(portraitStepPercent("saved")).toBe(100);
  });
});
