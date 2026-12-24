import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GuideNote } from "@/components/guide-note";
import { HowToUse } from "@/components/how-to-use";
import { AppStateProvider } from "@/lib/app-state";
import { GuideProvider } from "@/lib/guide-state";
import { PAGE_GUIDE } from "@/lib/page-guide";

function show(role: "student" | "teacher", page: "dashboard" | "honors" | "quizzes") {
  return render(
    <AppStateProvider role={role} email={role === "student" ? "math@hlc.edu.hk" : "chyeung@hlc.edu.hk"}>
      <GuideProvider page={page}>
        <p data-guide="welcome">Welcome back</p>
        <GuideNote target="welcome" />
        <p data-guide="leaderboard">Quizzes leaderboard</p>
        <GuideNote target="leaderboard" />
        <p data-guide="quiz-tabs">Upload corrections</p>
        <GuideNote target="quiz-tabs" />
        <HowToUse page={page} />
      </GuideProvider>
    </AppStateProvider>,
  );
}

describe("How to use", () => {
  it("opens numbered notes on the boxes, with a 44px button, and can open again", () => {
    const scroll = vi.fn();
    HTMLElement.prototype.scrollIntoView = scroll;
    show("student", "dashboard");
    const button = screen.getByRole("button", { name: "How to use" });
    expect(button.className).toContain("min-h-11");
    expect(button.className).toContain("min-w-11");
    fireEvent.click(button);
    expect(screen.getByText("How to use My dashboard")).toBeInTheDocument();
    expect(screen.getByText("Each numbered note sits on the box it explains. The page stays where it is.")).toBeInTheDocument();
    expect(screen.getByText("The first line is Welcome back, then your name. You see your own marks. You do not see another student's score.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.classList.contains("guide-open")).toBe(true);
    expect(scroll).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("How to use My dashboard")).toBeNull();
    expect(document.body.classList.contains("guide-open")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "How to use" }));
    expect(screen.getByText("How to use My dashboard")).toBeInTheDocument();
  });

  it("shows Honors and Quizzes notes on the boxes they explain", () => {
    const honors = show("student", "honors");
    fireEvent.click(screen.getByRole("button", { name: "How to use" }));
    expect(screen.getByText("This page is the quizzes leaderboard. The heading is Quizzes leaderboard. You see the top three names. Each name has a Chapter count and a Section count. You see names for the top places. You do not see their scores.")).toBeInTheDocument();
    expect(screen.getByText("A small cartoon, 32px, sits beside a name here when that student has an AI icon. A saved photo that is not an icon yet says Verification in process. A student with no photo shows a gray HLC icon and No icon yet.")).toBeInTheDocument();
    honors.unmount();
    show("student", "quizzes");
    fireEvent.click(screen.getByRole("button", { name: "How to use" }));
    expect(screen.getByText("This page has two tabs: Upload corrections and Re-quiz progress.")).toBeInTheDocument();
  });

  it("does not show the button on a teacher screen", () => {
    show("teacher", "dashboard");
    expect(screen.queryByRole("button", { name: "How to use" })).toBeNull();
    expect(screen.queryByText("The first line is Welcome back, then your name. You see your own marks. You do not see another student's score.")).toBeNull();
  });

  it("keeps teacher tools out of the guide", () => {
    const text = JSON.stringify(PAGE_GUIDE);
    expect(text).not.toMatch(/Data Entry|Class Management/);
    expect(text).toContain("Not yet available");
    expect(text).toContain("You just need to get 50% for your exam to pass!");
    expect(text).toContain("You do not see Daily performance.");
    expect(text).toContain("This photo will later be made into an AI icon.");
    expect(text).toContain("After it is saved, you cannot change it, and you are not asked again.");
    expect(text).toContain("Until that icon is ready, the page says Verification in process.");
    expect(text).not.toContain("You can skip and continue.");
    expect(text).not.toContain("update in process");
  });
});
