import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canSetPortrait, studentMustSetPortrait } from "@/lib/portrait-gate";

describe("portrait gate", () => {
  it("lets a student with no picture use the site", () => {
    expect(studentMustSetPortrait("student", null)).toBe(false);
    expect(studentMustSetPortrait("student", "")).toBe(false);
    expect(studentMustSetPortrait("student", "photo")).toBe(false);
  });

  it("lets a student take one photo, then keeps that icon", () => {
    expect(canSetPortrait("student", null)).toBe(true);
    expect(canSetPortrait("student", "photo")).toBe(false);
    expect(canSetPortrait("teacher", null)).toBe(false);
    expect(studentMustSetPortrait("teacher", null)).toBe(false);
  });

  it("saves the camera photo without calling Pollinations", () => {
    const source = readFileSync("src/lib/grading.functions.ts", "utf8");
    expect(source).not.toContain("pollinationsPortrait");
    expect(source).not.toContain("cartoonPrompt");
    expect(source).toContain("Your icon is already saved.");
    expect(source).toContain("fitPortraitJpeg");
  });
});
