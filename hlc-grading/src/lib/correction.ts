import { decode as decodeJpeg } from "jpeg-js";
import { decode as decodePng } from "fast-png";

export type HesReason = "no-upload" | "blank" | "unmarked" | "not-corrected";
export type PhotoVerdict = "blank" | "unmarked" | "not-corrected" | "done";

export interface PhotoCheck {
  blank: boolean;
  accepted: boolean;
  verdict: PhotoVerdict;
}

export const CORRECTION_REJECTED = "This paper needs to be redone.";
export const CORRECTION_SAVED = "This page was saved.";
export const CORRECTION_APPROVED = "Approved.";

export type ReviewMark = "red" | "yellow" | "green";

/** A complete correction is green only when the teacher has judged every wrong answer. The photo check never does that on its own. */
export function reviewMark(photo: PhotoCheck): Exclude<ReviewMark, "green"> {
  return photo.verdict === "done" ? "yellow" : "red";
}

export function correctionPaperStatus(pages: readonly { mark: ReviewMark | null; approved: boolean }[]): "approved" | "redo" | null {
  if (!pages.length) return null;
  return pages.every((page) => page.approved) ? "approved" : "redo";
}

export function correctionStudentLine(status: "approved" | "redo" | null): string | null {
  if (status === "approved") return CORRECTION_APPROVED;
  if (status === "redo") return CORRECTION_REJECTED;
  return null;
}

/** Calendar day in Hong Kong, YYYY-MM-DD. */
export function hongKongToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * A page is done only when the corrections sit on the marked mistakes of the original paper.
 * A blank image, the unmarked original, or writing that misses those mistakes is not done.
 * The student note never explains the check and never mentions detention.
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
  if (input.photo.accepted) return { detain: false, reason: null, studentNote: CORRECTION_SAVED };
  const reason: HesReason = input.photo.verdict === "blank" ? "blank" : input.photo.verdict === "not-corrected" ? "not-corrected" : "unmarked";
  return { detain: true, reason, studentNote: CORRECTION_REJECTED };
}

export function combinePages(pages: readonly PhotoCheck[]): PhotoCheck | null {
  if (!pages.length) return null;
  if (pages.every((page) => page.accepted)) return { blank: false, accepted: true, verdict: "done" };
  return pages.find((page) => page.verdict === "blank")
    ?? pages.find((page) => page.verdict === "not-corrected")
    ?? pages.find((page) => !page.accepted)
    ?? null;
}

export function hesTeacherLine(reason: HesReason): string {
  if (reason === "no-upload") return "The deadline passed with no correction photo. This student will be put in HES detention (留堂).";
  if (reason === "blank") return "The correction photo is blank. This student will be put in HES detention (留堂).";
  if (reason === "unmarked") return "The photo is the unmarked original paper. This student will be put in HES detention (留堂).";
  return "The photo does not correct the marked mistakes on the original paper. This student will be put in HES detention (留堂).";
}

function colour(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta !== 0 && max !== 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
    if (hue < 0) hue += 360;
  }
  return { hue, sat: max === 0 ? 0 : delta / max, max, delta, y: 0.299 * r + 0.587 * g + 0.114 * b };
}

function isCorrectionInk(r: number, g: number, b: number) {
  const ink = colour(r, g, b);
  return g > r + 6 && g + 4 >= b && ink.delta >= 14 && ink.sat >= 0.1 && ink.max >= 70 && ink.hue >= 65 && ink.hue <= 180;
}

function isMarkedMistake(r: number, g: number, b: number) {
  const mark = colour(r, g, b);
  return r > g + 14 && r > b + 8 && mark.sat >= 0.15 && mark.max >= 60 && (mark.hue <= 32 || mark.hue >= 332);
}

function check(verdict: PhotoVerdict): PhotoCheck {
  return { blank: verdict === "blank", accepted: verdict === "done", verdict };
}

/** Corrections have to sit on the marked mistakes, not on a blank page or away from those marks. */
export function inspectRgba(pixels: Uint8Array | Uint8ClampedArray, width: number, height: number): PhotoCheck {
  const count = width * height;
  if (width < 40 || height < 40 || pixels.length < count * 4) return check("blank");
  const cell = 8;
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const marked = new Uint8Array(cols * rows);
  let sum = 0;
  let sumSq = 0;
  let ink = 0;
  let marks = 0;
  let dark = 0;
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let markSpanX = width;
  let markMaxX = 0;
  let markSpanY = height;
  let markMaxY = 0;
  const inkAt: number[] = [];
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const r = pixels[p] ?? 0;
    const g = pixels[p + 1] ?? 0;
    const b = pixels[p + 2] ?? 0;
    const pixel = colour(r, g, b);
    sum += pixel.y;
    sumSq += pixel.y * pixel.y;
    const x = i % width;
    const y = Math.floor(i / width);
    if (isMarkedMistake(r, g, b)) {
      marks++;
      marked[Math.floor(y / cell) * cols + Math.floor(x / cell)] = 1;
      if (x < markSpanX) markSpanX = x;
      if (x > markMaxX) markMaxX = x;
      if (y < markSpanY) markSpanY = y;
      if (y > markMaxY) markMaxY = y;
      continue;
    }
    if (!isCorrectionInk(r, g, b)) {
      if (pixel.y < 145 && pixel.sat < 0.22) dark++;
      continue;
    }
    ink++;
    inkAt.push(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  const inkSpan = ink === 0 ? 0 : Math.max(maxX - minX, maxY - minY);
  const markSpan = marks === 0 ? 0 : Math.max(markMaxX - markSpanX, markMaxY - markSpanY);
  const ratio = ink / count;
  const writing = ink >= 80 && inkSpan >= 16 && ratio <= 0.35;
  const mistakes = marks >= 40 && markSpan >= 10;
  if (!writing && ink < 30 && marks < 20 && dark < count * 0.004 && (variance < 30 || (mean > 235 && variance < 80))) return check("blank");
  if (!writing) return check("unmarked");
  const reach = Math.max(40, Math.round(Math.min(width, height) * 0.14));
  const reachCells = Math.ceil(reach / cell);
  let near = 0;
  for (const index of inkAt) {
    const x = index % width;
    const y = Math.floor(index / width);
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    let found = false;
    for (let dy = -reachCells; dy <= reachCells && !found; dy++) {
      const row = cy + dy;
      if (row < 0 || row >= rows) continue;
      for (let dx = -reachCells; dx <= reachCells; dx++) {
        const col = cx + dx;
        if (col < 0 || col >= cols) continue;
        if (marked[row * cols + col]) {
          found = true;
          break;
        }
      }
    }
    if (found) near++;
  }
  if (!mistakes || near / ink < 0.28) return check("not-corrected");
  return check("done");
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
  if (!image) return check("blank");
  return inspectRgba(image.data, image.width, image.height);
}
