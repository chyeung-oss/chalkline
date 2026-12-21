/** A student with no saved picture cannot use the rest of the site. A teacher is never asked to set one. */
export function studentMustSetPortrait(role: string, image: string | null | undefined): boolean {
  return role === "student" && !image;
}

export function canSetPortrait(role: string): boolean {
  return role === "student";
}
