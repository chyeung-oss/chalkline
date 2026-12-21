import { describe, expect, it } from "vitest";
import { canSetPortrait, studentMustSetPortrait } from "@/lib/portrait-gate";

describe("portrait gate", () => {
  it("holds a student with no picture and lets a student with a picture through", () => {
    expect(studentMustSetPortrait("student", null)).toBe(true);
    expect(studentMustSetPortrait("student", "")).toBe(true);
    expect(studentMustSetPortrait("student", "cartoon")).toBe(false);
  });

  it("never asks a teacher to set a portrait", () => {
    expect(studentMustSetPortrait("teacher", null)).toBe(false);
    expect(canSetPortrait("teacher")).toBe(false);
    expect(canSetPortrait("student")).toBe(true);
  });
});
