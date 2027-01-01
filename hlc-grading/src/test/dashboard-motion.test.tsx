import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CountMark, CountNumber } from "@/components/count-mark";
import { countedMark, countedWhole, pageMotionAllowed } from "@/lib/visit-motion";

describe("dashboard motion", () => {
  it("counts from 0 and keeps one decimal", () => {
    expect(countedMark(160, 0)).toBe("0.0");
    expect(countedMark(160, 0.5)).toBe("80.0");
    expect(countedMark(160, 1)).toBe("160.0");
  });

  it("counts a leaderboard whole number from 0", () => {
    expect(countedWhole(4, 0)).toBe("0");
    expect(countedWhole(4, 1)).toBe("4");
    render(<CountNumber value={3} play={false} />);
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("shows a missing mark at once and does not count it", () => {
    render(<CountMark value={null} play missing="Not yet available" />);
    expect(screen.getByText("Not yet available")).toBeInTheDocument();
    expect(screen.queryByText("0.0")).toBeNull();
  });

  it("plays the motion every time the page is opened", () => {
    expect(pageMotionAllowed()).toBe(true);
    expect(pageMotionAllowed()).toBe(true);
  });

  it("skips the motion when the device asks for reduced motion", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    expect(pageMotionAllowed()).toBe(false);
    window.matchMedia = original;
  });
});
