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

/** Teacher and the Math tester still see Mr. Yeung's Classroom. A real student goes straight to Grades. */
export function seesClassroomHome(role: string, email: string | null | undefined): boolean {
  return canOpenClassworkDoing(role, email);
}

export function afterSignInPath(role: string, email: string | null | undefined): "/" | "/dashboard" {
  return seesClassroomHome(role, email) ? "/" : "/dashboard";
}

export function blockedClassworkPath(role: string, email: string | null | undefined): "/" | "/dashboard" {
  return seesClassroomHome(role, email) ? "/" : "/dashboard";
}

export function saveClassroomNext(area: ClassroomArea) {
  sessionStorage.setItem(CLASSROOM_NEXT_KEY, area);
}

export function takeClassroomNext(): ClassroomArea | null {
  const value = sessionStorage.getItem(CLASSROOM_NEXT_KEY);
  sessionStorage.removeItem(CLASSROOM_NEXT_KEY);
  return value === "classwork" || value === "grades" ? value : null;
}
