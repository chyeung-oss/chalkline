export const INK_HISTORY_LIMIT = 40;

export function blankInk(): string {
  return "";
}

export function pushInkHistory(history: string[], snapshot: string, limit = INK_HISTORY_LIMIT): string[] {
  if (history.at(-1) === snapshot) return history;
  const next = [...history, snapshot];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

export function undoInkHistory(history: string[]): { history: string[]; ink: string } {
  if (history.length <= 1) return { history, ink: history[0] ?? "" };
  const next = history.slice(0, -1);
  return { history: next, ink: next.at(-1) ?? "" };
}
