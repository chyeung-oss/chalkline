import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PreviewPortrait } from "@/components/student-portrait";
import { AppStateProvider } from "@/lib/app-state";

const previewState = vi.hoisted(() => ({ image: null as string | null, status: "ready" as "ready" | "pending" }));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => async () => ({ image: previewState.image, status: previewState.status, updatedAt: null }),
  };
});

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AppStateProvider role="teacher" email="chyeung@hlc.edu.hk">
      <QueryClientProvider client={client}>
        <PreviewPortrait studentNumber="HLC260055" />
      </QueryClientProvider>
    </AppStateProvider>,
  );
}

describe("teacher student view icons", () => {
  it("shows the gray default when the previewed student has no photo", async () => {
    previewState.image = null;
    previewState.status = "ready";
    show();
    expect(await screen.findByText("No icon yet.")).toBeInTheDocument();
    expect(screen.getByText("HLC")).toBeInTheDocument();
  });

  it("hides a saved photo that is not converted and says Verification in process", async () => {
    previewState.image = "Y2FtZXJh";
    previewState.status = "pending";
    const view = show();
    expect(await view.findByText("Verification in process.")).toBeInTheDocument();
    expect(view.container.querySelector("img")).toBeNull();
    expect(screen.queryByText("No icon yet.")).toBeNull();
  });

  it("shows a ready icon, including an older ready photo", async () => {
    previewState.image = "c2F2ZWQ=";
    previewState.status = "ready";
    const view = show();
    expect(await view.findByText((_, node) => node?.tagName === "IMG")).toBeInTheDocument();
    expect(view.container.querySelector("img")?.getAttribute("src")).toBe("data:image/jpeg;base64,c2F2ZWQ=");
    expect(screen.queryByText("No icon yet.")).toBeNull();
    expect(screen.queryByText("Verification in process.")).toBeNull();
  });
});
