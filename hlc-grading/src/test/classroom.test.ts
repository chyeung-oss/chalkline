import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLASSROOM_TITLE, CLASSROOM_YEAR_LINE, afterSignInPath, classNameFromRecord, classroomClassLine, classworkHome, gradesHome, seesClassroomHome } from "@/lib/classroom";

describe("classroom homepage", () => {
  it("uses the exact classroom title and the two area buttons", () => {
    const home = readFileSync("src/routes/index.tsx", "utf8");
    expect(CLASSROOM_TITLE).toBe("Mr. Yeung's Classroom");
    expect(home).toContain("CLASSROOM_TITLE");
    expect(home).toContain(">Classwork</Button>");
    expect(home).toContain(">Grades</Button>");
    expect(home).toContain("bg-primary p-12 text-primary-foreground");
    expect(home).toContain("bg-background p-8");
    expect(home).toContain("text-5xl font-semibold leading-tight");
    expect(home).not.toContain("Grading Portal");
    expect(home).toContain('void navigate({ to: "/auth" })');
  });

  it("opens Grades on the current grading site and keeps Classwork separate", () => {
    expect(gradesHome("teacher")).toBe("/entry");
    expect(gradesHome("student")).toBe("/dashboard");
    expect(classworkHome("teacher", "chyeung@hlc.edu.hk")).toBe("/classwork");
    expect(classworkHome("student", "math@hlc.edu.hk")).toBe("/classwork/do");
    expect(classworkHome("student", "1@hlc.edu.hk")).toBeNull();
    const layout = readFileSync("src/routes/_authenticated/route.tsx", "utf8");
    const gradesNav = layout.slice(layout.indexOf('to: "/entry"'), layout.indexOf("My dashboard"));
    expect(gradesNav).not.toContain("Classwork");
    expect(layout).toContain("classworkArea");
    expect(layout).toContain("blockedClassworkPath");
    expect(layout).toContain('navigate({ to: blockedClassworkPath(role, email), replace: true })');
    expect(readFileSync("src/routes/_authenticated/dashboard.tsx", "utf8")).not.toContain("Classwork");
    expect(readFileSync("src/routes/_authenticated/honors.tsx", "utf8")).not.toContain("Classwork");
    expect(readFileSync("src/routes/_authenticated/requiz.tsx", "utf8")).not.toContain("Classwork");
    expect(readFileSync("src/routes/_authenticated/entry.tsx", "utf8")).not.toContain("Classwork");
  });

  it("sends a real student straight to Grades and keeps the classroom homepage for the teacher and Math", () => {
    expect(seesClassroomHome("teacher", "chyeung@hlc.edu.hk")).toBe(true);
    expect(seesClassroomHome("student", "math@hlc.edu.hk")).toBe(true);
    expect(seesClassroomHome("student", "1@hlc.edu.hk")).toBe(false);
    expect(afterSignInPath("teacher", "chyeung@hlc.edu.hk")).toBe("/");
    expect(afterSignInPath("student", "math@hlc.edu.hk")).toBe("/");
    expect(afterSignInPath("student", "1@hlc.edu.hk")).toBe("/dashboard");
    const home = readFileSync("src/routes/index.tsx", "utf8");
    expect(home).toContain("seesClassroomHome");
    expect(home).toContain("afterSignInPath");
    expect(readFileSync("src/routes/auth.tsx", "utf8")).toContain("afterSignInPath");
    expect(readFileSync("src/routes/auth.tsx", "utf8")).toContain("2026-2027 Mathematics");
    expect(readFileSync("src/routes/auth.tsx", "utf8")).not.toContain("S4A 2026-2028 DSE Mathematics");
    expect(readFileSync("src/routes/_authenticated/classwork/do.tsx", "utf8")).toContain("blockedClassworkPath");
  });

  it("shows each signed-in account their own class line instead of the old S4A year line", () => {
    const home = readFileSync("src/routes/index.tsx", "utf8");
    expect(home).not.toContain("S4A 2026-2028 DSE Mathematics");
    expect(home).toContain("classroomClassLine");
    expect(home).toContain("classes(name)");
    expect(CLASSROOM_YEAR_LINE).toBe("2026-2027 Mathematics");
    expect(classroomClassLine({ signedIn: false, role: "none" })).toBe("2026-2027 Mathematics");
    expect(classroomClassLine({ signedIn: true, role: "student", className: "S4A" })).toBe("S4A");
    expect(classroomClassLine({ signedIn: true, role: "student", className: "S3M3" })).toBe("S3M3");
    expect(classroomClassLine({ signedIn: true, role: "student", className: "S1M1" })).toBe("S1M1");
    expect(classroomClassLine({ signedIn: true, role: "teacher", classNames: ["S4A", "S1M1", "S3M4", "S3M3"] })).toBe("S1M1, S3M3, S3M4, S4A");
    expect(classroomClassLine({ signedIn: true, role: "teacher", classNames: ["S4A", "S1M1", "S3M4", "S3M3"] })).not.toBe("S4A");
    expect(classNameFromRecord({ name: "S4A" })).toBe("S4A");
    expect(classNameFromRecord([{ name: "S3M3" }])).toBe("S3M3");
  });
});
