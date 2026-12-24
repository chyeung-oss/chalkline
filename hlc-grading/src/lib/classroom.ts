import { canOpenClassworkDoing } from "@/lib/classwork";

export const CLASSROOM_NEXT_KEY = "hlc-classroom-next";
export const CLASSROOM_TITLE = "Mr. Yeung's Classroom";
export const CLASSROOM_YEAR_LINE = "2026-2027 Mathematics";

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

/** Signed-out visitors see the year. A student sees their class name. The teacher sees every class, not one invented class. */
export function classroomClassLine(input: {
  signedIn: boolean;
  role: string;
  className?: string | null;
  classNames?: readonly string[] | null;
}): string {
  if (!input.signedIn) return CLASSROOM_YEAR_LINE;
  if (input.role === "teacher") {
    const names = [...new Set((input.classNames ?? []).map((name) => name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return names.length ? names.join(", ") : CLASSROOM_YEAR_LINE;
  }
  const className = (input.className ?? "").trim();
  return className || CLASSROOM_YEAR_LINE;
}

export function classNameFromRecord(classes: { name?: string | null } | { name?: string | null }[] | null | undefined): string {
  const row = Array.isArray(classes) ? classes[0] : classes;
  return (row?.name ?? "").trim();
}

export function saveClassroomNext(area: ClassroomArea) {
  sessionStorage.setItem(CLASSROOM_NEXT_KEY, area);
}

export function takeClassroomNext(): ClassroomArea | null {
  const value = sessionStorage.getItem(CLASSROOM_NEXT_KEY);
  sessionStorage.removeItem(CLASSROOM_NEXT_KEY);
  return value === "classwork" || value === "grades" ? value : null;
}
