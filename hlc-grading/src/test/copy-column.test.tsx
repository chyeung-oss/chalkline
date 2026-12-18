import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CopyColumn, columnCopyText } from "@/components/copy-column";

describe("copy column", () => {
  it("copies one column as lines and leaves the rest of the page off the clipboard", () => {
    render(
      <div>
        <p>Ada</p>
        <CopyColumn label="A1" values={["120.0", "Not yet available", "80.5"]} />
        <p>Overall ranking</p>
      </div>,
    );
    const column = screen.getByRole("group", { name: "A1" });
    fireEvent.pointerDown(column);
    const selected = window.getSelection()?.toString() ?? "";
    expect(selected).toContain("120.0");
    expect(selected).toContain("Not yet available");
    expect(selected).not.toContain("Ada");
    expect(selected).not.toContain("A1");
    expect(selected).not.toContain("Overall ranking");

    const written: string[] = [];
    fireEvent.copy(column, {
      clipboardData: {
        setData: (_type: string, value: string) => {
          written.push(value);
        },
      },
    });
    expect(written).toEqual([columnCopyText(["120.0", "Not yet available", "80.5"])]);
    expect(written[0]).toBe("120.0\nNot yet available\n80.5");
    expect(written[0]).not.toContain("Ada");
  });
});
