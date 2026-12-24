import { canOpenClassworkDoing } from "@/lib/classwork";

export const CLASSROOM_NEXT_KEY = "hlc-classroom-next";
export const CLASSROOM_TITLE = "Mr. Yeung's Classroom";

export type ClassroomArea = "classwork" | "grades";

export function gradesHome(role: string): "/entry" | "/dashboard" {
  return role === "teacher" ? "/entry" : "/dashboard";
}

export function classworkHome(role: string, email: string | null | undefined): "/classwork" | "/classwork/do" | null {
  if (!canOpenClassworkDoing(role, email)) return null;
  return role === "teacher" ? "/classwork" : "/classwork/do";
}

export function saveClassroomNext(area: ClassroomArea) {
  sessionStorage.setItem(CLASSROOM_NEXT_KEY, area);
}

export function takeClassroomNext(): ClassroomArea | null {
  const value = sessionStorage.getItem(CLASSROOM_NEXT_KEY);
  sessionStorage.removeItem(CLASSROOM_NEXT_KEY);
  return value === "classwork" || value === "grades" ? value : null;
}
