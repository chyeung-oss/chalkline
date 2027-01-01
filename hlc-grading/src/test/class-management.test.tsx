import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewClassPage } from "@/routes/_authenticated/classes/new";
import { AppStateProvider } from "@/lib/app-state";
import { addClassStudents, createClass, deleteClass, getPrintMarks, getRoster, listClasses, removeClassStudent } from "@/lib/grading.functions";

const CLASS_ID = "11111111-1111-4111-8111-111111111111";
const STUDENT_ID = "22222222-2222-4222-8222-222222222222";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return { ...actual, useNavigate: () => () => {} };
});

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: (fn: unknown) => {
      if (fn === listClasses) return async () => [{ id: CLASS_ID, name: "S4A", term: "T1", label: "S4A T1" }];
      if (fn === getRoster) return async () => [{ id: STUDENT_ID, name: "CHAN Tai Man", class_number: 1, class_label: "4A", student_number: "HLC230009" }];
      if (fn === getPrintMarks) return async () => [];
      if (fn === createClass || fn === addClassStudents || fn === removeClassStudent || fn === deleteClass) {
        return async () => ({ ok: true, id: CLASS_ID, count: 1, name: "CHAN Tai Man", label: "S4A T1" });
      }
      return async () => null;
    },
  };
});

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AppStateProvider role="teacher" email="chyeung@hlc.edu.hk">
      <QueryClientProvider client={client}>
        <NewClassPage />
      </QueryClientProvider>
    </AppStateProvider>,
  );
}

describe("class management buttons", () => {
  it("opens edit, keeps remove careful, and keeps delete off until the class name is typed", async () => {
    show();
    expect(await screen.findByRole("button", { name: "Edit class" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete class" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit class" }));
    expect(await screen.findByText("CHAN Tai Man")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    const removeStudent = screen.getByRole("button", { name: "Remove student" });
    expect(removeStudent).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Student name"), { target: { value: "CHAN" } });
    expect(removeStudent).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Student name"), { target: { value: "CHAN Tai Man" } });
    expect(removeStudent).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "Delete class" }));
    const deleteButtons = screen.getAllByRole("button", { name: "Delete class" });
    const confirmDelete = deleteButtons.find((button) => button.hasAttribute("disabled")) ?? deleteButtons[1]!;
    expect(confirmDelete).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText("S4A T1"), { target: { value: "S4A" } });
    expect(confirmDelete).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText("S4A T1"), { target: { value: "S4A T1" } });
    expect(confirmDelete).toBeEnabled();
  });
});
