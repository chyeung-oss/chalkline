import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { McChoices } from "@/components/mc-choices";
import { ShortAnswer } from "@/components/short-answer";
import { WritingPad } from "@/components/writing-pad";
import { deleteMathText, insertMathText } from "@/lib/math-insert";
import { pushInkHistory, undoInkHistory } from "@/lib/ink-history";

describe("classwork answer methods", () => {
  it("lets the student choose A, B, C, or D, with 44px buttons and no writing space", () => {
    const onChoose = vi.fn();
    render(<McChoices value="" disabled={false} onChoose={onChoose} />);
    for (const choice of ["A", "B", "C", "D"]) {
      const button = screen.getByRole("button", { name: choice });
      expect(button.className).toContain("min-h-11");
      fireEvent.click(button);
    }
    expect(onChoose.mock.calls.map((call) => call[0])).toEqual(["A", "B", "C", "D"]);
    expect(screen.queryByLabelText("Writing area")).toBeNull();
    expect(screen.queryByLabelText("Write the answer here")).toBeNull();
  });

  it("types a short answer and inserts power and square root from the math keyboard", () => {
    const onChange = vi.fn();
    const { rerender } = render(<ShortAnswer value="" disabled={false} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Type the answer"), { target: { value: "x" } });
    expect(onChange).toHaveBeenCalledWith("x");
    rerender(<ShortAnswer value="x" disabled={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Square" }));
    expect(onChange).toHaveBeenCalledWith("x²");
    fireEvent.click(screen.getByRole("button", { name: "Power" }));
    expect(onChange).toHaveBeenCalledWith("x^");
    fireEvent.click(screen.getByRole("button", { name: "Square root" }));
    expect(onChange).toHaveBeenCalledWith("x√");
    expect(screen.getByRole("button", { name: "Power" }).className).toContain("min-h-11");
    expect(screen.getByRole("button", { name: "Square root" }).className).toContain("min-h-11");
    expect(insertMathText("x", "²", 1, 1)).toEqual({ value: "x²", caret: 2 });
    expect(deleteMathText("x²", 2, 2)).toEqual({ value: "x", caret: 1 });
  });

  it("keeps undo and erase on the long-question writing pad, with 44px buttons", () => {
    render(<WritingPad ink="" disabled={false} onInk={() => undefined} />);
    const undo = screen.getByRole("button", { name: "Undo" });
    const erase = screen.getByRole("button", { name: "Erase" });
    expect(undo.className).toContain("min-h-11");
    expect(erase.className).toContain("min-h-11");
    expect(undo).toBeDisabled();
    expect(erase).not.toBeDisabled();
    expect(screen.getByLabelText("Writing area")).toBeInTheDocument();
    const afterStroke = pushInkHistory([""], "stroke-1");
    expect(undoInkHistory(afterStroke)).toEqual({ history: [""], ink: "" });
    expect(undoInkHistory(pushInkHistory(afterStroke, ""))).toEqual({ history: ["", "stroke-1"], ink: "stroke-1" });
  });
});
