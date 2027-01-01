import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listedPortraitNumbers, parseHighlight } from "@/lib/grading.server";

describe("listed portraits", () => {
  it("names only the honors top 3 and overall places of 10 or better, including a tie at 10th", () => {
    const highlights = parseHighlight({
      board: [
        { rank: 1, name: "A", total: 9, sq: 1, cq: 2, isMe: false, studentNumber: "HLC1" },
        { rank: 3, name: "B", total: 4, sq: 2, cq: 0, isMe: false, studentNumber: "hlc2" },
        { rank: 4, name: "C", total: 2, sq: 1, cq: 0, isMe: false, studentNumber: "HLC3" },
      ],
      overallBoard: [
        { rank: 10, name: "D", isMe: false, studentNumber: "HLC10" },
        { rank: 10, name: "E", isMe: false, studentNumber: "HLC10B" },
        { rank: 11, name: "F", isMe: false, studentNumber: "HLC11" },
      ],
    });
    expect(highlights.overallBoard.find((row) => row.name === "F")?.studentNumber).toBeNull();
    expect(highlights.board.find((row) => row.name === "C")?.studentNumber).toBe("HLC3");
    expect(listedPortraitNumbers(highlights).sort()).toEqual(["HLC1", "HLC10", "HLC10B", "hlc2"]);
  });

  it("asks for no portrait when a listed student has none", () => {
    const highlights = parseHighlight({
      board: [{ rank: 1, name: "A", total: 1, sq: 0, cq: 1, isMe: true }],
      overallBoard: [{ rank: 1, name: "A", isMe: true, studentNumber: "" }],
    });
    expect(listedPortraitNumbers(highlights)).toEqual([]);
  });

  it("includes each quiz-card name and leaves a place after 10th without a portrait", () => {
    const highlights = parseHighlight({
      top3: [{ assessmentId: "quiz", rank: 2, name: "Ada", isMe: false, studentNumber: "HLCQ" }],
      overallBoard: [{ rank: 11, name: "Bea", isMe: false, studentNumber: "HLC11" }],
    });
    expect(highlights.top3[0]?.studentNumber).toBe("HLCQ");
    expect(highlights.overallBoard[0]?.studentNumber).toBeNull();
    expect(listedPortraitNumbers(highlights)).toEqual(["HLCQ"]);
  });

  it("lets a teacher load every class portrait, while a student still loads only listed places", () => {
    const functions = readFileSync("src/lib/grading.functions.ts", "utf8");
    const listed = functions.slice(functions.indexOf("async function listedPortraitRows"), functions.indexOf("export const getListedPortraitIndex"));
    expect(listed).toContain('context.role === "teacher"');
    expect(listed).toContain('.from("students").select("student_number")');
    expect(listed).toContain("listedPortraitNumbers(parseHighlight(highlights.data))");
  });
});
