import { decode as decodeJpeg } from "jpeg-js";
import { decode as decodePng } from "fast-png";

export type HesReason = "no-upload" | "blank" | "no-green";

export interface PhotoCheck {
  blank: boolean;
  green: boolean;
}

/** Calendar day in Hong Kong, YYYY-MM-DD. */
export function hongKongToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * A photo counts only when green-pen writing is on the paper.
 * A blank image, or a photo of the original paper with no green writing, is not done.
 * The student note never mentions detention.
 */
export function correctionOutcome(input: { due: string | null; today: string; photo: PhotoCheck | null }): {
  detain: boolean;
  reason: HesReason | null;
  studentNote: string | null;
} {
  if (!input.due) return { detain: false, reason: null, studentNote: null };
  if (!input.photo) {
    const late = input.today > input.due;
    return { detain: late, reason: late ? "no-upload" : null, studentNote: null };
  }
  if (input.photo.blank) {
    return { detain: true, reason: "blank", studentNote: "This photo is blank. Upload a photo of the paper with your green-pen corrections." };
  }
  if (!input.photo.green) {
    return { detain: true, reason: "no-green", studentNote: "This photo does not show green-pen corrections on the paper." };
  }
  return { detain: false, reason: null, studentNote: "Correction photo saved." };
}

export function hesTeacherLine(reason: HesReason): string {
  if (reason === "no-upload") return "The deadline passed with no correction photo. This student will be put in HES detention (留堂).";
  if (reason === "blank") return "The correction photo is blank. This student will be put in HES detention (留堂).";
  return "The photo does not show green-pen corrections on the paper. This student will be put in HES detention (留堂).";
}

function isGreenInk(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 28 || max < 50 || max === 0) return false;
  if (delta / max < 0.22) return false;
  if (!(g > r && g > b)) return false;
  let hue: number;
  if (max === r) hue = 60 * (((g - b) / delta) % 6);
  else if (max === g) hue = 60 * ((b - r) / delta + 2);
  else hue = 60 * ((r - g) / delta + 4);
  if (hue < 0) hue += 360;
  return hue >= 75 && hue <= 170;
}

/** Green writing has to cover a real stroke, not a speck, and not the whole frame. */
export function inspectRgba(pixels: Uint8Array | Uint8ClampedArray, width: number, height: number): PhotoCheck {
  const count = width * height;
  if (width < 40 || height < 40 || pixels.length < count * 4) return { blank: true, green: false };
  let sum = 0;
  let sumSq = 0;
  let green = 0;
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const r = pixels[p] ?? 0;
    const g = pixels[p + 1] ?? 0;
    const b = pixels[p + 2] ?? 0;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    sum += y;
    sumSq += y * y;
    if (!isGreenInk(r, g, b)) continue;
    green++;
    const x = i % width;
    const row = Math.floor(i / width);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (row < minY) minY = row;
    if (row > maxY) maxY = row;
  }
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  const span = green === 0 ? 0 : Math.max(maxX - minX, maxY - minY);
  const ratio = green / count;
  const greenWriting = green >= 120 && span >= 24 && ratio >= 0.00015 && ratio <= 0.35;
  const blank = !greenWriting && green < 40 && (variance < 20 || (mean > 235 && variance < 50));
  return { blank, green: greenWriting && !blank };
}

export function decodeCorrectionImage(bytes: Uint8Array): { width: number; height: number; data: Uint8Array } | null {
  if (bytes.length < 32 || bytes.length > 5_000_000) return null;
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  try {
    if (jpeg) {
      const raw = decodeJpeg(bytes, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 24 });
      return { width: raw.width, height: raw.height, data: raw.data };
    }
    if (png) {
      const raw = decodePng(bytes);
      const channels = raw.channels ?? (raw.depth === 8 ? Math.round(raw.data.length / (raw.width * raw.height)) : 4);
      if (channels === 4) return { width: raw.width, height: raw.height, data: raw.data as Uint8Array };
      if (channels === 3) {
        const src = raw.data as Uint8Array;
        const data = new Uint8Array(raw.width * raw.height * 4);
        for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
          data[j] = src[i] ?? 0;
          data[j + 1] = src[i + 1] ?? 0;
          data[j + 2] = src[i + 2] ?? 0;
          data[j + 3] = 255;
        }
        return { width: raw.width, height: raw.height, data };
      }
      return null;
    }
  } catch {
    return null;
  }
  return null;
}

export function inspectCorrectionBytes(bytes: Uint8Array): PhotoCheck {
  const image = decodeCorrectionImage(bytes);
  if (!image) return { blank: true, green: false };
  return inspectRgba(image.data, image.width, image.height);
}
