import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PASS_LINE_MS, PassLine } from "@/components/pass-line";

afterEach(() => {
  vi.useRealTimers();
});

describe("pass line", () => {
  it("rotates the four cheers and keeps the calculated A3 line", () => {
    vi.useFakeTimers();
    render(<PassLine name="Ada" a1={160} a2={120} a3={null} />);
    expect(screen.getByText("Ada, add oil ah.")).toBeInTheDocument();
    expect(screen.getByText("A3 still needed: 50.0 out of 200.")).toBeInTheDocument();
    expect(screen.queryByText(/80/)).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(PASS_LINE_MS); });
    expect(screen.getByText("Ada, ga yau ah.")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(PASS_LINE_MS); });
    expect(screen.getByText("Ada, cha siu siu ja.")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(PASS_LINE_MS); });
    expect(screen.getByText("Ada, hou fong hei ah.")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(PASS_LINE_MS); });
    expect(screen.getByText("Ada, add oil ah.")).toBeInTheDocument();
    expect(screen.getByText("A3 still needed: 50.0 out of 200.")).toBeInTheDocument();
  });

  it("rotates only the passed lines", () => {
    vi.useFakeTimers();
    render(<PassLine name="Ada" a1={100} a2={100} a3={100} />);
    expect(screen.getByText("Ada, hou lek lek ah nei. You have passed.")).toBeInTheDocument();
    expect(screen.queryByText(/A3 still needed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/add oil/)).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(PASS_LINE_MS); });
    expect(screen.getByText("Ada, ho sai lei ah. You have passed.")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(PASS_LINE_MS); });
    expect(screen.getByText("Ada, dim gai nei gum ging geh? You have passed.")).toBeInTheDocument();
  });
});
