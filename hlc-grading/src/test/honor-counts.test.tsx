import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HonorCounts } from "@/components/honor-counts";

describe("honor counts", () => {
  it("shows the three counts under their labels, each with a cartoon", () => {
    const view = render(<HonorCounts sq={3} cq={2} hwA={5} />);
    expect(screen.getByText("Top three, section quizzes")).toBeInTheDocument();
    expect(screen.getByText("Top three, chapter quizzes")).toBeInTheDocument();
    expect(screen.getByText("Homework A")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(view.container.querySelectorAll("svg")).toHaveLength(3);
    expect(view.container.querySelector("[data-guide='honor-counts']")).not.toBeNull();
  });
});
