import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ScoreTimeline } from "@/components/score-timeline";

const points = [
  { id: "sq1a", label: "SQ1a", mine: 80, average: 70 },
  { id: "cq4", label: "CQ4", mine: 90, average: 75 },
  { id: "jfq3", label: "JFQ 3", mine: 60, average: 65 },
];

describe("across the term chart", () => {
  it("hides paper names until a point is touched or clicked", () => {
    render(<ScoreTimeline points={points} />);
    expect(screen.queryByText("SQ1a")).toBeNull();
    expect(screen.queryByText("CQ4")).toBeNull();
    expect(screen.queryByText("JFQ 3")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "SQ1a" }));
    expect(screen.getByText("SQ1a")).toBeInTheDocument();
    expect(screen.queryByText("CQ4")).toBeNull();
    fireEvent.pointerDown(screen.getByRole("button", { name: "JFQ 3" }));
    expect(screen.getByText("JFQ 3")).toBeInTheDocument();
    expect(screen.queryByText("SQ1a")).toBeNull();
  });
});
