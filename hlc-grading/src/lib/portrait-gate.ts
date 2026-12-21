/** A student with no saved picture can still use the site. A teacher is never asked to set one. */
export function studentMustSetPortrait(role: string, image: string | null | undefined): boolean {
  void role;
  void image;
  return false;
}

/** A student may take one camera photo. After that photo is saved, the icon stays. */
export function canSetPortrait(role: string, image: string | null | undefined): boolean {
  return role === "student" && !image;
}
