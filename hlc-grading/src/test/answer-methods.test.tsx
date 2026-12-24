import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { McChoices } from "@/components/mc-choices";
import { ShortAnswer } from "@/components/short-answer";
import { WritingPad } from "@/components/writing-pad";
import { applyTypedPower, deleteMathText, insertMathText, toSuperscript } from "@/lib/math-insert";
import { pushInkHistory, undoInkHistory } from "@/lib/ink-history";

function ShortAnswerHarness({ start = "" }: { start?: string }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <ShortAnswer value={value} disabled={false} onChange={setValue} />
      <p>Typed: {value || "none"}</p>
    </>
  );
}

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
    render(<ShortAnswerHarness start="x" />);
    fireEvent.click(screen.getByRole("button", { name: "Square" }));
    expect(screen.getByText("Typed: x²")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cube" }));
    expect(screen.getByText("Typed: x²³")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Power" }));
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    expect(screen.getByText("Typed: x²³²")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "^" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Square root" }));
    expect(screen.getByText("Typed: x²³²√")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Power" }).className).toContain("min-h-11");
    expect(screen.getByRole("button", { name: "Square root" }).className).toContain("min-h-11");
    expect(insertMathText("x", "²", 1, 1)).toEqual({ value: "x²", caret: 2 });
    expect(deleteMathText("x²", 2, 2)).toEqual({ value: "x", caret: 1 });
    expect(toSuperscript("2")).toBe("²");
    expect(applyTypedPower("x", "x2")).toEqual({ value: "x²", stay: true });
  });

  it("shows Power as a superscript, such as x², and not as x^2", () => {
    render(<ShortAnswerHarness />);
    fireEvent.change(screen.getByLabelText("Type the answer"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Power" }));
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    expect(screen.getByLabelText("Type the answer")).toHaveValue("x²");
    expect(screen.getByLabelText("Type the answer")).not.toHaveValue("x^2");
    fireEvent.change(screen.getByLabelText("Type the answer"), { target: { value: "x²3" } });
    expect(screen.getByLabelText("Type the answer")).toHaveValue("x²³");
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
