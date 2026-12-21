import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CountMark } from "@/components/count-mark";
import { countedMark, dashboardMotionAllowed, markDashboardMotionPlayed } from "@/lib/visit-motion";

afterEach(() => {
  sessionStorage.clear();
});

describe("dashboard motion", () => {
  it("counts from 0 and keeps one decimal", () => {
    expect(countedMark(160, 0)).toBe("0.0");
    expect(countedMark(160, 0.5)).toBe("80.0");
    expect(countedMark(160, 1)).toBe("160.0");
  });

  it("shows a missing mark at once and does not count it", () => {
    render(<CountMark value={null} play missing="Not yet available" />);
    expect(screen.getByText("Not yet available")).toBeInTheDocument();
    expect(screen.queryByText("0.0")).toBeNull();
  });

  it("plays the dashboard motion only once per visit", () => {
    expect(dashboardMotionAllowed()).toBe(true);
    markDashboardMotionPlayed();
    expect(dashboardMotionAllowed()).toBe(false);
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
    expect(dashboardMotionAllowed()).toBe(false);
    window.matchMedia = original;
  });
});
