import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PortraitCamera } from "@/components/student-portrait";
import { PORTRAIT_EDGE } from "@/lib/portrait";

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

  it("saves a 1080px square from a larger camera frame", async () => {
    HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })),
      },
    });
    const drawImage = vi.fn();
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage }),
      toDataURL: () => "data:image/jpeg;base64,c2F2ZWQ=",
    };
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag === "canvas") return canvas as unknown as HTMLCanvasElement;
      return createElement(tag);
    });
    const captured: string[] = [];
    render(<PortraitCamera onClose={() => {}} onCapture={(image) => captured.push(image)} />);
    const video = document.querySelector("video");
    expect(video).toBeTruthy();
    Object.defineProperty(video, "videoWidth", { configurable: true, value: 1920 });
    Object.defineProperty(video, "videoHeight", { configurable: true, value: 1080 });
    fireEvent.loadedMetadata(video!);
    const take = await screen.findByRole("button", { name: "Take photo" });
    await waitFor(() => expect(take).not.toBeDisabled());
    fireEvent.click(take);
    expect(canvas.width).toBe(PORTRAIT_EDGE);
    expect(canvas.height).toBe(PORTRAIT_EDGE);
    expect(drawImage).toHaveBeenCalled();
    expect(captured).toEqual(["c2F2ZWQ="]);
  });
});

