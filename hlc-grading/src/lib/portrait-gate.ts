/** Icon making is paused. A student with no saved picture can still use the site. */
export const ICON_MAKING_PAUSED = true;

/** A student is never held for a missing picture. A teacher is never asked to set one. */
export function studentMustSetPortrait(role: string, image: string | null | undefined): boolean {
  void role;
  void image;
  return false;
}

export function canSetPortrait(role: string): boolean {
  return !ICON_MAKING_PAUSED && role === "student";
}
