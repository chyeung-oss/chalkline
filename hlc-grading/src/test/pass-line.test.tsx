import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PassLine } from "@/components/pass-line";
import { passCheerLines } from "@/lib/scoring";

afterEach(() => {
  sessionStorage.clear();
  vi.useRealTimers();
});

describe("pass line", () => {
  it("keeps one cheer for the visit and shows the calculated A3 line", () => {
    vi.useFakeTimers();
    render(<PassLine name="Ada" a1={160} a2={120} a3={null} />);
    const lines = passCheerLines("Ada", false);
    const shown = lines.filter((line) => screen.queryByText(line));
    expect(shown).toEqual([shown[0]]);
    expect(screen.getByText("You just need to get 100.0 for your Exam to pass!")).toBeInTheDocument();
    expect(screen.queryByText(/80/)).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(20000); });
    expect(screen.getByText(shown[0]!)).toBeInTheDocument();
    expect(lines.filter((line) => screen.queryByText(line))).toEqual(shown);
  });

  it("keeps one passed line and leaves the A3 line off", () => {
    render(<PassLine name="Ada" a1={100} a2={100} a3={100} />);
    const lines = passCheerLines("Ada", true);
    const shown = lines.filter((line) => screen.queryByText(line));
    expect(shown).toHaveLength(1);
    expect(screen.queryByText(/A3 still needed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/You just need/)).not.toBeInTheDocument();
    expect(screen.queryByText(/add oil/)).not.toBeInTheDocument();
  });

  it("shows the same line again on the next render in this visit", () => {
    sessionStorage.setItem("hlc-pass-line:needed:Ada", "Ada, 5 hou fong hei ah! 🙌");
    const { unmount } = render(<PassLine name="Ada" a1={160} a2={120} a3={null} />);
    expect(screen.getByText("Ada, 5 hou fong hei ah! 🙌")).toBeInTheDocument();
    unmount();
    render(<PassLine name="Ada" a1={160} a2={120} a3={null} />);
    expect(screen.getByText("Ada, 5 hou fong hei ah! 🙌")).toBeInTheDocument();
    expect(screen.queryByText("Ada, add oil ah.")).not.toBeInTheDocument();
  });
});
