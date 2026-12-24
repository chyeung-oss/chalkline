import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ClassworkQuestions } from "@/components/classwork-questions";
import { startClassworkQuestions, type ClassworkDraftQuestion } from "@/lib/classwork";

function Harness() {
  const [questions, setQuestions] = useState<ClassworkDraftQuestion[]>(startClassworkQuestions);
  return <ClassworkQuestions questions={questions} onChange={setQuestions} onImage={() => {}} />;
}

describe("classwork questions", () => {
  it("starts with one question, adds and deletes, and keeps at least one", () => {
    render(<Harness />);
    expect(screen.getByText("Question 1")).toBeInTheDocument();
    expect(screen.queryByText("Question 2")).toBeNull();
    const firstDelete = screen.getByRole("button", { name: "Delete question 1" });
    expect(firstDelete).toBeDisabled();
    expect(firstDelete.className).toContain("min-h-11");
    const add = screen.getByRole("button", { name: "Add question" });
    expect(add.className).toContain("min-h-11");
    fireEvent.click(add);
    expect(screen.getByText("Question 2")).toBeInTheDocument();
    const secondDelete = screen.getByRole("button", { name: "Delete question 2" });
    expect(screen.getByRole("button", { name: "Delete question 1" })).not.toBeDisabled();
    fireEvent.click(secondDelete);
    expect(screen.queryByText("Question 2")).toBeNull();
    expect(screen.getByText("Question 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete question 1" })).toBeDisabled();
  });
});
