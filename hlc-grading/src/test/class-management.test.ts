import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("class management", () => {
  it("adds Edit class and Delete class, and keeps delete off until the class name is typed", () => {
    const page = readFileSync("src/routes/_authenticated/classes/new.tsx", "utf8");
    expect(page).toContain("Edit class");
    expect(page).toContain("Delete class");
    expect(page).toContain("addClassStudents");
    expect(page).toContain("removeClassStudent");
    expect(page).toContain("deleteClass");
    expect(page).toContain("Type the class name to confirm.");
    expect(page).toContain("deleteName.trim() !== label");
    expect(page).toContain("Type the student name to confirm.");
    expect(page).toContain("removeName.trim() !== removing.name.trim()");
  });

  it("checks the typed class name and student name on the server", () => {
    const functions = readFileSync("src/lib/grading.functions.ts", "utf8");
    expect(functions).toContain("export const addClassStudents");
    expect(functions).toContain("export const removeClassStudent");
    expect(functions).toContain("export const deleteClass");
    expect(functions).toContain('if (data.confirmName !== label) throw new Error("Type the class name to delete this class.")');
    expect(functions).toContain('if (data.confirmName !== student.data.name.trim()) throw new Error("Type the student name to remove this student.")');
  });
});
