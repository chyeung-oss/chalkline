import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PortraitSetup, StudentPortrait } from "@/components/student-portrait";
import { AppStateProvider } from "@/lib/app-state";

const portraitState = vi.hoisted(() => ({ image: null as string | null, status: "ready" as "ready" | "pending" }));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => async () => ({ image: portraitState.image, status: portraitState.status, updatedAt: null }),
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
  it("lets a student with no photo take a camera photo, and shows the gray default", async () => {
    portraitState.image = null;
    portraitState.status = "ready";
    show("1@hlc.edu.hk");
    expect(await screen.findByText("No icon yet.")).toBeInTheDocument();
    expect(screen.getByText("HLC")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take your profile picture" })).toBeInTheDocument();
    expect(screen.queryByText("Verification in process.")).toBeNull();
    expect(screen.queryByText("Set your profile picture")).toBeNull();
    expect(document.querySelector("input[type=file]")).toBeNull();
  });

  it("shows a converted icon and does not offer another photo", async () => {
    portraitState.image = "c2F2ZWQ=";
    portraitState.status = "ready";
    const view = show("1@hlc.edu.hk");
    expect(await view.findByText((_, node) => node?.tagName === "IMG")).toBeInTheDocument();
    expect(view.container.querySelector("img")?.getAttribute("src")).toBe("data:image/jpeg;base64,c2F2ZWQ=");
    expect(screen.queryByRole("button", { name: "Take your profile picture" })).toBeNull();
    expect(screen.queryByText("No icon yet.")).toBeNull();
    expect(screen.queryByText("Verification in process.")).toBeNull();
  });

  it("hides a saved camera photo and says Verification in process until the AI icon exists", async () => {
    portraitState.image = "Y2FtZXJh";
    portraitState.status = "pending";
    const view = show("1@hlc.edu.hk");
    expect(await view.findByText("Verification in process.")).toBeInTheDocument();
    expect(view.container.querySelector("img")).toBeNull();
    expect(screen.queryByText("HLC")).toBeNull();
    expect(screen.queryByText("No icon yet.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Take your profile picture" })).toBeNull();
  });

  it("lets the Math tester take another photo after an icon is saved", async () => {
    portraitState.image = "c2F2ZWQ=";
    portraitState.status = "ready";
    const view = show("math@hlc.edu.hk");
    expect(await view.findByText((_, node) => node?.tagName === "IMG")).toBeInTheDocument();
    expect(view.getByRole("button", { name: "Take your profile picture" })).toBeInTheDocument();
    expect(view.container.querySelector("img")?.getAttribute("src")).toBe("data:image/jpeg;base64,c2F2ZWQ=");
    expect(screen.queryByText("No icon yet.")).toBeNull();
  });

  it("asks a student with no photo to take one, with no Skip", async () => {
    portraitState.image = null;
    portraitState.status = "ready";
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <AppStateProvider role="student" email="1@hlc.edu.hk">
        <QueryClientProvider client={client}>
          <PortraitSetup />
        </QueryClientProvider>
      </AppStateProvider>,
    );
    expect(await screen.findByText("Set your profile picture")).toBeInTheDocument();
    expect(screen.getByText("The camera is the only way to take it. There is no file upload.")).toBeInTheDocument();
    expect(screen.getByText("This photo will later be made into an AI icon.")).toBeInTheDocument();
    expect(screen.getByText("Face the camera")).toBeInTheDocument();
    expect(screen.getByText("Face inside the frame")).toBeInTheDocument();
    expect(screen.getByText("Good light")).toBeInTheDocument();
    expect(screen.getByText("Hold still")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  });
});
