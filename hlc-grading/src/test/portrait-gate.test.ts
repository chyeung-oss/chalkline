import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canReplacePortrait, canSetPortrait, portraitSaveImage, studentMustSetPortrait } from "@/lib/portrait-gate";

describe("portrait gate", () => {
  it("lets a student with no picture use the site", () => {
    expect(studentMustSetPortrait("student", null)).toBe(false);
    expect(studentMustSetPortrait("student", "")).toBe(false);
    expect(studentMustSetPortrait("student", "photo")).toBe(false);
  });

  it("lets a student take one photo, then keeps that icon", () => {
    expect(canSetPortrait("student", null, "1@hlc.edu.hk")).toBe(true);
    expect(canSetPortrait("student", "photo", "1@hlc.edu.hk")).toBe(false);
    expect(canSetPortrait("teacher", null, "chyeung@hlc.edu.hk")).toBe(false);
    expect(studentMustSetPortrait("teacher", null)).toBe(false);
  });

  it("lets only the Math tester replace a saved icon", () => {
    expect(canReplacePortrait("Math@hlc.edu.hk")).toBe(true);
    expect(canReplacePortrait("math@hlc.edu.hk")).toBe(true);
    expect(canReplacePortrait("1@hlc.edu.hk")).toBe(false);
    expect(canSetPortrait("student", "photo", "math@hlc.edu.hk")).toBe(true);
    expect(canSetPortrait("student", "photo", "Math@hlc.edu.hk")).toBe(true);
  });

  it("reads a missing save payload without the raw checker text", () => {
    expect(portraitSaveImage(undefined)).toBeNull();
    expect(portraitSaveImage({ image: "a".repeat(32) })).toBe("a".repeat(32));
    expect(() => portraitSaveImage({})).toThrow("Could not save your picture.");
    try {
      portraitSaveImage(undefined);
    } catch (error) {
      expect(String(error)).not.toContain("invalid_type");
    }
  });

  it("saves the camera photo without calling Pollinations", () => {
    const source = readFileSync("src/lib/grading.functions.ts", "utf8");
    expect(source).not.toContain("pollinationsPortrait");
    expect(source).not.toContain("cartoonPrompt");
    expect(source).toContain("Your icon is already saved.");
    expect(source).toContain("fitPortraitJpeg");
    expect(source).toContain("canReplacePortrait");
    expect(source).toContain("export const generatePortrait");
    expect(source).toContain("portraitSaveImage");
  });
});
