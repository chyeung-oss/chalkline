import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkCircle } from "@/components/mark-circle";

describe("marks circles", () => {
  it("shows the score, class mean, and total in circles", () => {
    render(
      <div>
        <MarkCircle kind="score" value="18" />
        <MarkCircle kind="mean" value="15.2" />
        <MarkCircle kind="total" value="20" />
        <MarkCircle kind="score" value="ABS" />
      </div>,
    );
    expect(screen.getByText("18").className).toContain("rounded-full");
    expect(screen.getByText("15.2").className).toContain("rounded-full");
    expect(screen.getByText("20").className).toContain("rounded-full");
    expect(screen.getByText("ABS")).toBeInTheDocument();
    expect(screen.getByText("18").className).toContain("size-14");
  });
});
