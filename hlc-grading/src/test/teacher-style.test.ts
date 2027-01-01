import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("teacher view style", () => {
  it("counts and glows teacher ranking marks, and copies the stored values", () => {
    const dashboard = readFileSync("src/routes/_authenticated/dashboard.tsx", "utf8");
    expect(dashboard).toContain("RankingMark");
    expect(dashboard).toContain("rankingScoreEffect");
    expect(dashboard).toContain("pageMotionAllowed");
    expect(dashboard).toContain("TeacherRankingTable");
    expect(dashboard).toContain("align-middle");
    expect(dashboard).toContain("student-play");
    expect(dashboard).toContain("TeacherName");
    expect(dashboard).toContain("useListedPortraits");
  });

  it("uses the student Honors count-up, first-place glow, and drawings on the teacher Honors page", () => {
    const honors = readFileSync("src/routes/_authenticated/honors.tsx", "utf8");
    const teacher = honors.slice(honors.indexOf("function TeacherHonors"), honors.indexOf("function StudentHonors"));
    expect(teacher).toContain("student-play");
    expect(teacher).toContain("HonorsArt");
    expect(teacher).toContain("illustrated play={play} glowFirst");
    expect(teacher).toContain("glowFirst play={play}");
    expect(teacher).toContain("CountMark");
    expect(teacher).toContain("<CountMark value={lead.delta} play={play} />%");
    expect(teacher).toContain("<CountMark value={r.delta} play={play} />%");
    expect(honors).toContain("percentScoreEffect");
  });

  it("puts the rounder student card style on the teacher layout too", () => {
    const layout = readFileSync("src/routes/_authenticated/route.tsx", "utf8");
    expect(layout).toContain('className="student-play mx-auto max-w-7xl px-6 py-8"');
    expect(layout).toContain("PortraitSetup");
    expect(layout).toContain("studentMustSetPortrait");
    expect(layout).not.toContain("Skip");
  });
});
