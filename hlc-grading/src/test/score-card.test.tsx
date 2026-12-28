import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ScoreCard } from "@/components/score-card";

const quiz = {
  title: "Chapter 2 SQ 1a",
  kind: "SQ" as const,
  givenOn: "2026-12-01",
  total: 20,
  grade: null,
  score: 18,
  absent: false,
  average: 76,
  stats: { mean: 76, low: 40, high: 100 },
};

describe("score details", () => {
  it("shows the mark in a circle, the total beside it, and Low, Mean, and High", () => {
    render(<ScoreCard paper={quiz} date="1 Dec 2026" mark="18" />);
    expect(screen.getByText("18").className).toContain("size-20");
    expect(screen.getByText("18").className).toContain("rounded-full");
    expect(screen.getByText("Out of 20 pts")).toBeInTheDocument();
    expect(screen.getByText("Low")).toBeInTheDocument();
    expect(screen.getByText("8.0")).toBeInTheDocument();
    expect(screen.getByText("Mean")).toBeInTheDocument();
    expect(screen.getByText("15.2")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("20.0")).toBeInTheDocument();
    expect(screen.getByText("18").className).toContain("score-glow");
  });

  it("keeps ABS, homework letters, and a blank homework, and shows the homework mean as a letter", () => {
    const { rerender } = render(<ScoreCard paper={{ ...quiz, title: "Homework 1", kind: "HW", total: null, score: null, absent: true, average: 72, stats: { mean: 72, low: 40, high: 100 } }} date="3 Dec 2026" mark="ABS" />);
    expect(screen.getByText("ABS")).toBeInTheDocument();
    expect(screen.getByText("ABS").className).not.toContain("score-glow");
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.queryByText("72.0%")).toBeNull();
    expect(screen.getByText("40.0%")).toBeInTheDocument();
    expect(screen.getByText("100.0%")).toBeInTheDocument();
    rerender(<ScoreCard paper={{ ...quiz, title: "Homework 2", kind: "HW", total: null, score: null, grade: "A", average: 72, stats: { mean: 72, low: 40, high: 100 } }} date="4 Dec 2026" mark="A" />);
    expect(screen.getByText("A").className).toContain("score-full");
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.queryByText("Homework letter")).toBeNull();
    rerender(<ScoreCard paper={{ ...quiz, title: "Homework 3", kind: "HW", total: null, score: null, grade: null, average: 72, stats: { mean: 72, low: 40, high: 100 } }} date="5 Dec 2026" mark="not yet entered" />);
    expect(screen.getByText("not yet entered")).toBeInTheDocument();
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.queryByText("Daily performance")).toBeNull();
  });
});
