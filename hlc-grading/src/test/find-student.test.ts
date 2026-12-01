import { describe, expect, it } from "vitest";
import { findStudentIndex } from "@/lib/find-student";

const students = [
  { name: "WONG Mei", class_number: 12 },
  { name: "CHAN Tai Man", class_number: 1 },
  { name: "LEE Siu Ming", class_number: 10 },
];

describe("find a student without reordering the sheet", () => {
  it("matches a partial name wherever the row sits", () => {
    expect(findStudentIndex(students, "chan")).toBe(1);
    expect(findStudentIndex(students, "tai")).toBe(1);
    expect(findStudentIndex(students, "siu mi")).toBe(2);
  });

  it("prefers an exact class number over a longer number that starts the same way", () => {
    expect(findStudentIndex(students, "1")).toBe(1);
    expect(findStudentIndex(students, "10")).toBe(2);
    expect(findStudentIndex(students, "12")).toBe(0);
  });

  it("returns no row for a blank or unknown query", () => {
    expect(findStudentIndex(students, "  ")).toBe(-1);
    expect(findStudentIndex(students, "zzz")).toBe(-1);
  });
});
