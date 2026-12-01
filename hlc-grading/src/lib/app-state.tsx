import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getView } from "./grading.functions";

interface AppState {
  role: "teacher" | "student";
  email: string;
  classId: string | null;
  setClassId: (id: string | null) => void;
  previewStudentId: string | null;
  setPreviewStudentId: (id: string | null) => void;
}
const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ role, email, children }: { role: "teacher" | "student"; email: string; children: ReactNode }) {
  const [classId, setClassId] = useState<string | null>(null);
  const [previewStudentId, setPreviewStudentId] = useState<string | null>(null);
  return (
    <Ctx.Provider value={{ role, email, classId, setClassId, previewStudentId, setPreviewStudentId }}>{children}</Ctx.Provider>
  );
}
export function useAppState() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppState outside provider");
  return v;
}

export function useView() {
  const { classId, previewStudentId, role } = useAppState();
  const fn = useServerFn(getView);
  const preview = role === "teacher" ? previewStudentId : null;
  return useQuery({
    queryKey: ["view", classId, preview],
    queryFn: () => fn({ data: { classId, previewStudentId: preview } }),
  });
}
