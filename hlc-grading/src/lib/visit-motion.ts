const KEY = "hlc-dashboard-motion";

/** True only on the first dashboard view of this visit, and only when motion is allowed. */
export function dashboardMotionAllowed(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return sessionStorage.getItem(KEY) !== "1";
}

export function markDashboardMotionPlayed(): void {
  sessionStorage.setItem(KEY, "1");
}

/** The mark shown while it counts from 0. The display stays at 1 decimal. */
export function countedMark(value: number, progress: number): string {
  const t = Math.min(1, Math.max(0, progress));
  return (value * t).toFixed(1);
}
