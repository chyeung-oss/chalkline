export function insertMathText(value: string, insert: string, start: number, end: number): { value: string; caret: number } {
  const from = Math.max(0, Math.min(start, value.length));
  const to = Math.max(from, Math.min(end, value.length));
  const next = `${value.slice(0, from)}${insert}${value.slice(to)}`;
  return { value: next, caret: from + insert.length };
}

export function deleteMathText(value: string, start: number, end: number): { value: string; caret: number } {
  const from = Math.max(0, Math.min(start, value.length));
  const to = Math.max(from, Math.min(end, value.length));
  if (from !== to) return { value: `${value.slice(0, from)}${value.slice(to)}`, caret: from };
  if (from === 0) return { value, caret: 0 };
  return { value: `${value.slice(0, from - 1)}${value.slice(from)}`, caret: from - 1 };
}
