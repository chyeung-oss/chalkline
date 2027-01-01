import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TeacherRankingTable } from "@/routes/_authenticated/dashboard";

const dashboard = readFileSync("src/routes/_authenticated/dashboard.tsx", "utf8");
const functions = readFileSync("src/lib/grading.functions.ts", "utf8");

describe("teacher dashboard icons", () => {
  it("loads every class portrait for the teacher and keeps student boards on listed places", () => {
    expect(functions).toContain('if (context.role === "teacher")');
    expect(functions).toContain('.from("students").select("student_number").eq("class_id", classId)');
    expect(functions).toContain("listedPortraitNumbers(parseHighlight(highlights.data))");
    expect(functions).toContain('if (!row || row.status !== "ready") return null');
  });

  it("puts a ready icon beside each teacher dashboard name and leaves the student dashboard unchanged", () => {
    const teacher = dashboard.slice(dashboard.indexOf("function TeacherName"), dashboard.indexOf("function PersonalDashboard"));
    const student = dashboard.slice(dashboard.indexOf("function PersonalDashboard"), dashboard.indexOf("function CorrectionExcuses"));
    expect(teacher).toContain("useListedPortraits(v.cls.id)");
    expect(teacher).toContain("TeacherName");
    expect(teacher).toContain("boardPortrait");
    expect(teacher).toContain("align-middle");
    expect(student).toContain("topOverallPlaces(v.overallBoard)");
    expect(student).not.toContain("TeacherName");
  });

  it("keeps a glowing ranking score on the same row as the name and ready icon", () => {
    const view = render(
      <TeacherRankingTable
        play={false}
        lastSeen={new Map([["s1", null]])}
        numbers={new Map([["s1", "HLC260055"]])}
        portraits={[{ studentNumber: "hlc260055", image: "c2F2ZWQ=", updatedAt: "2026-12-28T15:00:38.787Z", status: "ready" }]}
        rows={[{ studentId: "s1", name: "Koo Ching Lam (Koby)", classLabel: "1B", classNumber: 3, a1: 180, a2: 160, a3: 170, overall: 168 }]}
      />,
    );
    const name = screen.getByText("Koo Ching Lam (Koby)");
    const row = name.closest("tr");
    expect(row).not.toBeNull();
    expect(row?.querySelector("img")?.getAttribute("src")).toBe("data:image/jpeg;base64,c2F2ZWQ=");
    expect(row?.querySelector("img")?.className).toContain("size-16");
    const glow = row?.querySelector(".score-glow");
    expect(glow).not.toBeNull();
    expect(row?.contains(glow!)).toBe(true);
    expect(screen.queryByText("No icon yet.")).toBeNull();
    expect(view.container.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("hides a pending camera photo and shows the gray default when there is no icon", () => {
    const pending = render(
      <TeacherRankingTable
        play={false}
        lastSeen={new Map([["s2", null]])}
        numbers={new Map([["s2", "HLC230009"]])}
        portraits={[{ studentNumber: "HLC230009", image: null, updatedAt: "2026-12-28T15:00:38.787Z", status: "pending" }]}
        rows={[{ studentId: "s2", name: "Pending Student", classLabel: "4A", classNumber: 1, a1: null, a2: null, a3: null, overall: null }]}
      />,
    );
    expect(pending.getByText("Verification in process.")).toBeInTheDocument();
    expect(pending.container.querySelector("img")).toBeNull();
    pending.unmount();

    const missing = render(
      <TeacherRankingTable
        play={false}
        lastSeen={new Map([["s3", null]])}
        numbers={new Map([["s3", "HLC240045"]])}
        portraits={[]}
        rows={[{ studentId: "s3", name: "No Photo", classLabel: "3B", classNumber: 2, a1: 80, a2: 80, a3: 80, overall: 80 }]}
      />,
    );
    expect(missing.getByText("HLC")).toBeInTheDocument();
    expect(missing.getByText("No icon yet.")).toBeInTheDocument();
    expect(missing.container.querySelector("img")).toBeNull();
    const row = missing.getByText("No Photo").closest("tr");
    expect(row?.querySelector(".score-low")).not.toBeNull();
  });
});
