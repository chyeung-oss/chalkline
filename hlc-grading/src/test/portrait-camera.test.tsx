import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PortraitCamera } from "@/components/student-portrait";

const originalPlay = HTMLMediaElement.prototype.play;

afterEach(() => {
  HTMLMediaElement.prototype.play = originalPlay;
  vi.unstubAllGlobals();
});

describe("portrait camera", () => {
  it("shows a face example and the picture guidelines, with no file upload", () => {
    HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })),
      },
    });
    render(<PortraitCamera onClose={() => {}} onCapture={() => {}} />);
    expect(screen.getByText("Example")).toBeInTheDocument();
    expect(screen.getByText("Face the camera")).toBeInTheDocument();
    expect(screen.getByText("Face inside the frame")).toBeInTheDocument();
    expect(screen.getByText("Good light")).toBeInTheDocument();
    expect(screen.getByText("Hold still")).toBeInTheDocument();
    expect(document.querySelector("input[type=file]")).toBeNull();
    const take = screen.getByRole("button", { name: "Take photo" });
    const close = screen.getByRole("button", { name: "Close" });
    expect(take.className).toContain("min-h-11");
    expect(take.className).toContain("min-w-11");
    expect(close.className).toContain("min-h-11");
    expect(close.className).toContain("min-w-11");
  });
});
