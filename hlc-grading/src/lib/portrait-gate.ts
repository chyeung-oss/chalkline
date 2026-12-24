/** The tester account that may replace a saved icon. Stored address is lowercase. */
export const ICON_TESTER_EMAIL = "math@hlc.edu.hk";

const PORTRAIT_ASK_SKIP_KEY = "hlc-icon-ask-skipped";

/** A student with no saved picture is asked to set one. The ask does not block the site. A teacher is never asked. */
export function studentMustSetPortrait(role: string, image: string | null | undefined): boolean {
  return role === "student" && !image;
}

/** Skip lasts for this sign-in only. The next login asks again until a photo is saved. */
export function portraitAskSkipped(storage: Pick<Storage, "getItem"> | null | undefined): boolean {
  return storage?.getItem(PORTRAIT_ASK_SKIP_KEY) === "1";
}

export function skipPortraitAsk(storage: Pick<Storage, "setItem"> | null | undefined): void {
  storage?.setItem(PORTRAIT_ASK_SKIP_KEY, "1");
}

export function clearPortraitAskSkip(storage: Pick<Storage, "removeItem"> | null | undefined): void {
  storage?.removeItem(PORTRAIT_ASK_SKIP_KEY);
}

export function studentShouldSeePortraitAsk(
  role: string,
  image: string | null | undefined,
  skipped: boolean,
): boolean {
  return studentMustSetPortrait(role, image) && !skipped;
}

/** Only the Math tester may replace an icon that is already saved. */
export function canReplacePortrait(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === ICON_TESTER_EMAIL;
}

/** A student may take one camera photo. After that photo is saved, the icon stays, unless this is the Math tester. */
export function canSetPortrait(role: string, image: string | null | undefined, email?: string | null): boolean {
  if (role !== "student") return false;
  if (!image) return true;
  return canReplacePortrait(email);
}

/**
 * Read the camera photo from a save call.
 * A missing payload is allowed so an older page can finish a save that already stored the photo.
 * A bad payload gets a plain message, not the raw checker text.
 */
export function portraitSaveImage(data: unknown): string | null {
  if (data == null) return null;
  if (typeof data !== "object") throw new Error("Could not save your picture.");
  const image = (data as { image?: unknown }).image;
  if (typeof image !== "string" || image.length < 32 || image.length > 7_000_000) {
    throw new Error("Could not save your picture.");
  }
  return image;
}
