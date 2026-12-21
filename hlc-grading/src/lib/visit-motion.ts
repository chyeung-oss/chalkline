/** True when this page open may play motion. Reduced motion stays off. */
export function pageMotionAllowed(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return true;
}

/** The mark shown while it counts from 0. The display stays at 1 decimal. */
export function countedMark(value: number, progress: number): string {
  const t = Math.min(1, Math.max(0, progress));
  return (value * t).toFixed(1);
}

/** A whole number shown while it counts from 0. */
export function countedWhole(value: number, progress: number): string {
  const t = Math.min(1, Math.max(0, progress));
  return String(Math.round(value * t));
}
