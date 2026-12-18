const DENIED_KEY = "hlc-auth-denied";

export function markUnknownAccount() {
  sessionStorage.setItem(DENIED_KEY, "1");
}

export function takeUnknownAccount(): boolean {
  if (sessionStorage.getItem(DENIED_KEY) !== "1") return false;
  sessionStorage.removeItem(DENIED_KEY);
  return true;
}
