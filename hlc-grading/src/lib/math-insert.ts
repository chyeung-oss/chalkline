const SUPERSCRIPT: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
};

export function toSuperscript(text: string): string {
  return [...text].map((character) => SUPERSCRIPT[character] ?? character).join("");
}

export function isDigitText(text: string): boolean {
  return /^[0-9]+$/.test(text);
}

export function applyTypedPower(previous: string, next: string): { value: string; stay: boolean } {
  if (next.length < previous.length) return { value: next, stay: true };
  if (!next.startsWith(previous)) {
    const converted = toSuperscript(next);
    return { value: converted, stay: /[0-9]/.test(next) };
  }
  const added = next.slice(previous.length);
  return { value: previous + toSuperscript(added), stay: isDigitText(added) };
}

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
