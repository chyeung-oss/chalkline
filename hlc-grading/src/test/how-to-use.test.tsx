import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HowToUse } from "@/components/how-to-use";
import { AppStateProvider } from "@/lib/app-state";
import { PAGE_GUIDE } from "@/lib/page-guide";

function show(role: "student" | "teacher", page: "dashboard" | "honors" | "quizzes") {
  return render(
    <AppStateProvider role={role} email={role === "student" ? "math@hlc.edu.hk" : "chyeung@hlc.edu.hk"}>
      <HowToUse page={page} />
    </AppStateProvider>,
  );
}

describe("How to use", () => {
  it("opens the dashboard walkthrough again later, with a 44px button", () => {
    show("student", "dashboard");
    const button = screen.getByRole("button", { name: "How to use" });
    expect(button.className).toContain("min-h-11");
    expect(button.className).toContain("min-w-11");
    fireEvent.click(button);
    expect(screen.getByRole("dialog", { name: "How to use My dashboard" })).toBeInTheDocument();
    expect(screen.getByText("The first line is Welcome back, then your name.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "How to use" }));
    expect(screen.getByRole("dialog", { name: "How to use My dashboard" })).toBeInTheDocument();
  });

  it("uses the Honors and Quizzes facts from the student tutorial", () => {
    const honors = show("student", "honors");
    fireEvent.click(screen.getByRole("button", { name: "How to use" }));
    expect(screen.getByText("This page is the quizzes leaderboard.")).toBeInTheDocument();
    honors.unmount();
    show("student", "quizzes");
    fireEvent.click(screen.getByRole("button", { name: "How to use" }));
    expect(screen.getByText("This page has two tabs: Upload corrections and Re-quiz progress.")).toBeInTheDocument();
  });

  it("does not show the button on a teacher screen", () => {
    show("teacher", "dashboard");
    expect(screen.queryByRole("button", { name: "How to use" })).toBeNull();
  });

  it("keeps teacher tools out of the walkthrough", () => {
    const text = JSON.stringify(PAGE_GUIDE);
    expect(text).not.toMatch(/Data Entry|Class Management/);
    expect(text).toContain("Not yet available");
    expect(text).toContain("You just need to get 50% for your exam to pass!");
    expect(text).toContain("You do not see Daily performance.");
  });
});
