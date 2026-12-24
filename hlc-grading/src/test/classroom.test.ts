import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLASSROOM_TITLE, classworkHome, gradesHome } from "@/lib/classroom";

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
    expect(layout).toContain('navigate({ to: "/", replace: true })');
    expect(readFileSync("src/routes/_authenticated/dashboard.tsx", "utf8")).not.toContain("Classwork");
    expect(readFileSync("src/routes/_authenticated/honors.tsx", "utf8")).not.toContain("Classwork");
    expect(readFileSync("src/routes/_authenticated/requiz.tsx", "utf8")).not.toContain("Classwork");
    expect(readFileSync("src/routes/_authenticated/entry.tsx", "utf8")).not.toContain("Classwork");
  });
});
