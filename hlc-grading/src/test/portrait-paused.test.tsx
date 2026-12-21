import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudentPortrait } from "@/components/student-portrait";

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => async () => ({ image: null, status: "ready", updatedAt: null }),
  };
});

describe("paused profile icon", () => {
  it("shows the gray HLC default, No icon yet, and update in process, with no camera", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <StudentPortrait />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("No icon yet.")).toBeInTheDocument();
    expect(screen.getByText("HLC")).toBeInTheDocument();
    expect(screen.getByText("update in process")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Take your profile picture" })).toBeNull();
    expect(screen.queryByText("Set your profile picture")).toBeNull();
    expect(screen.queryByText("Take photo")).toBeNull();
    expect(document.querySelector("input[type=file]")).toBeNull();
  });
});
