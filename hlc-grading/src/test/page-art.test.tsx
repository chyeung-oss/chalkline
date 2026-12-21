import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CameraSetupArt, ChapterQuizArt, CorrectionEmptyArt, HomeworkArt, HonorsArt, HonorsEmptyArt, QuizzesArt, ReportCardArt, RequizEmptyArt, SectionQuizArt, SignInArt } from "@/components/page-art";
import { Empty } from "@/components/portal";

describe("page illustrations", () => {
  it("draws each picture in the page and keeps the empty-state words readable", () => {
    const view = render(
      <>
        <SignInArt />
        <CameraSetupArt />
        <ReportCardArt />
        <SectionQuizArt />
        <ChapterQuizArt />
        <HomeworkArt />
        <HonorsArt />
        <QuizzesArt />
        <HonorsEmptyArt />
        <CorrectionEmptyArt />
        <RequizEmptyArt />
        <Empty art={<CorrectionEmptyArt />}>No correction to upload.</Empty>
      </>,
    );
    expect(view.container.querySelectorAll("svg")).toHaveLength(12);
    expect(screen.getByText("No correction to upload.")).toBeInTheDocument();
    expect(view.container.textContent?.toLowerCase()).not.toMatch(/mario|luigi|peach|bowser/);
  });
});
