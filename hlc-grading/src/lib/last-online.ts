/** Teacher dashboard text for a student's last visit. Times are Hong Kong time. */
export function lastOnlineText(iso: string | null | undefined): string {
  if (!iso) return "Never been online";
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return "Never been online";
  const text = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(when);
  return `${text} HKT`;
}
