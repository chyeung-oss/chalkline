import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lastOnlineText } from "@/lib/last-online";
import { buildStudentView, buildStudentViewSafe, buildTeacherView } from "@/lib/grading.server";
import { buildScoreMap, type Assessment, type Student } from "@/lib/scoring";

const migration = readFileSync("supabase/migrations/20261221130000_student_last_seen.sql", "utf8");
const dashboard = readFileSync("src/routes/_authenticated/dashboard.tsx", "utf8");
const studentShell = readFileSync("src/routes/_authenticated/route.tsx", "utf8");

const students: Student[] = [
  { id: "s1", student_number: "230101", class_label: "S4A", class_number: 1, name: "Ada Chan", last_seen_at: "2026-12-21T12:30:00.000Z" },
  { id: "s2", student_number: "230102", class_label: "S4A", class_number: 2, name: "Ben Lee", last_seen_at: null },
];
const assessments: Assessment[] = [
  { id: "sq1", kind: "SQ", title: "Section quiz 1", total: 20, position: 1, givenOn: "2026-12-01" },
];
const loaded = {
  cls: { id: "c1", name: "S4A", term: "T1", paper2: true },
  students,
  assessments,
  map: buildScoreMap([]),
};

describe("last online", () => {
  it("shows Hong Kong time, and says when a student has never been online", () => {
    expect(lastOnlineText(null)).toBe("Never been online");
    expect(lastOnlineText(undefined)).toBe("Never been online");
    expect(lastOnlineText("2026-12-21T12:30:00.000Z")).toBe("21 Dec 2026, 8:30 pm HKT");
  });

  it("gives the teacher each student's last visit and keeps it off the student view", () => {
    const teacher = buildTeacherView(loaded);
    expect(teacher.students.map((student) => student.last_seen_at)).toEqual(["2026-12-21T12:30:00.000Z", null]);
    expect(teacher.absence.map((row) => row.lastSeenAt)).toEqual(["2026-12-21T12:30:00.000Z", null]);

    const preview = buildStudentView(loaded, "s1", [{ id: "c1", label: "S4A T1" }]);
    const own = buildStudentViewSafe(loaded, "s1", [{ id: "c1", label: "S4A T1" }], { top3: [], board: [], overallBoard: [], card: { sq: 0, cq: 0, rank: null } }, []);
    expect(JSON.stringify(preview)).not.toContain("last_seen");
    expect(JSON.stringify(preview)).not.toContain("lastSeen");
    expect(JSON.stringify(preview)).not.toContain("2026-12-21T12:30:00.000Z");
    expect(JSON.stringify(own)).not.toContain("last_seen");
    expect(JSON.stringify(own)).not.toContain("Ben Lee");
  });

  it("records a student visit and shows the time on the teacher dashboard only", () => {
    expect(migration).toContain("last_seen_at");
    expect(migration).toContain("touch_last_seen");
    expect(migration).toContain("from anon");
    expect(migration).toContain("if public.is_teacher() then");
    expect(migration).not.toMatch(/update\s+public\.scores/i);
    expect(studentShell).toContain("recordStudentVisit");
    expect(studentShell).toContain('role !== "student"');
    expect(dashboard).toContain("Last online");
    expect(dashboard).toContain("lastOnlineText");
    expect(readFileSync("src/lib/last-online.ts", "utf8")).toContain("Never been online");
    const studentDashboard = dashboard.slice(dashboard.indexOf("function PersonalDashboard"));
    expect(studentDashboard).not.toContain("lastOnlineText");
    expect(studentDashboard).not.toContain("Last online");
  });
});
