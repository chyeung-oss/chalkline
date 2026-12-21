import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canSetPortrait, ICON_MAKING_PAUSED, studentMustSetPortrait } from "@/lib/portrait-gate";

describe("portrait gate", () => {
  it("lets a student with no picture use the site", () => {
    expect(ICON_MAKING_PAUSED).toBe(true);
    expect(studentMustSetPortrait("student", null)).toBe(false);
    expect(studentMustSetPortrait("student", "")).toBe(false);
    expect(studentMustSetPortrait("student", "cartoon")).toBe(false);
  });

  it("never asks a teacher to set a portrait", () => {
    expect(studentMustSetPortrait("teacher", null)).toBe(false);
    expect(canSetPortrait("teacher")).toBe(false);
    expect(canSetPortrait("student")).toBe(false);
  });

  it("does not call Pollinations while icon making is paused", () => {
    const source = readFileSync("src/lib/grading.functions.ts", "utf8");
    expect(source).not.toContain("pollinationsPortrait");
    expect(source).toContain("update in process");
  });
});
