import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PortraitSetup, StudentPortrait } from "@/components/student-portrait";
import { AppStateProvider } from "@/lib/app-state";

const portraitState = vi.hoisted(() => ({ image: null as string | null }));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => async () => ({ image: portraitState.image, status: "ready", updatedAt: null }),
  };
});

function show(email: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AppStateProvider role="student" email={email}>
      <QueryClientProvider client={client}>
        <StudentPortrait />
      </QueryClientProvider>
    </AppStateProvider>,
  );
}

describe("camera photo icon", () => {
  it("lets a student with no icon take a camera photo, and does not say update in process", async () => {
    portraitState.image = null;
    show("1@hlc.edu.hk");
    expect(await screen.findByText("No icon yet.")).toBeInTheDocument();
    expect(screen.getByText("HLC")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take your profile picture" })).toBeInTheDocument();
    expect(screen.queryByText("update in process")).toBeNull();
    expect(screen.queryByText("Set your profile picture")).toBeNull();
    expect(document.querySelector("input[type=file]")).toBeNull();
  });

  it("shows a saved icon and does not offer another photo", async () => {
    portraitState.image = "c2F2ZWQ=";
    const view = show("1@hlc.edu.hk");
    expect(await view.findByText((_, node) => node?.tagName === "IMG")).toBeInTheDocument();
    expect(view.container.querySelector("img")?.getAttribute("src")).toBe("data:image/jpeg;base64,c2F2ZWQ=");
    expect(screen.queryByRole("button", { name: "Take your profile picture" })).toBeNull();
    expect(screen.queryByText("No icon yet.")).toBeNull();
    expect(screen.queryByText("update in process")).toBeNull();
  });

  it("lets the Math tester take another photo after an icon is saved", async () => {
    portraitState.image = "c2F2ZWQ=";
    const view = show("math@hlc.edu.hk");
    expect(await view.findByText((_, node) => node?.tagName === "IMG")).toBeInTheDocument();
    expect(view.getByRole("button", { name: "Take your profile picture" })).toBeInTheDocument();
    expect(view.container.querySelector("img")?.getAttribute("src")).toBe("data:image/jpeg;base64,c2F2ZWQ=");
    expect(screen.queryByText("No icon yet.")).toBeNull();
  });

  it("asks a student with no icon to set a picture, and Skip continues", async () => {
    portraitState.image = null;
    const skipped: string[] = [];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <AppStateProvider role="student" email="1@hlc.edu.hk">
        <QueryClientProvider client={client}>
          <PortraitSetup onSkip={() => skipped.push("skip")} />
        </QueryClientProvider>
      </AppStateProvider>,
    );
    expect(await screen.findByText("Set your profile picture")).toBeInTheDocument();
    expect(screen.getByText("The camera is the only way to take it. There is no file upload.")).toBeInTheDocument();
    const skip = screen.getByRole("button", { name: "Skip" });
    expect(skip.className).toContain("min-h-11");
    fireEvent.click(skip);
    expect(skipped).toEqual(["skip"]);
  });
});
