import { decode as decodeJpeg } from "jpeg-js";
import { decode as decodePng } from "fast-png";

export type HesReason = "no-upload" | "blank" | "unmarked" | "not-corrected";
export type PhotoVerdict = "blank" | "unmarked" | "not-corrected" | "partial" | "done";

export interface PhotoCheck {
  blank: boolean;
  accepted: boolean;
  verdict: PhotoVerdict;
}

export const CORRECTION_REJECTED = "This paper needs to be redone.";
export const CORRECTION_SAVED = "This page was saved.";
export const CORRECTION_APPROVED = "Approved.";

export type ReviewMark = "red" | "yellow" | "green";

/** The photo check sets the colour. Green means every wrong answer is covered. Yellow means only some are. */
export function reviewMark(photo: PhotoCheck): ReviewMark {
  if (photo.verdict === "done") return "green";
  if (photo.verdict === "partial") return "yellow";
  return "red";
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
  return { blank: verdict === "blank", accepted: verdict === "done" || verdict === "partial", verdict };
}

/**
 * A circled or crossed answer is a wrong answer. A tick on a correct line is not.
 * Green when every wrong answer has a correction beside it, yellow when only some do.
 */
function correctionCoverage(pixels: Uint8Array | Uint8ClampedArray, width: number, height: number): "done" | "partial" | "not-corrected" {
  const cell = 4;
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const marked = new Uint8Array(cols * rows);
  const ink = new Uint8Array(cols * rows);
  for (let i = 0, p = 0; i < width * height; i++, p += 4) {
    const x = i % width;
    const y = Math.floor(i / width);
    const slot = Math.floor(y / cell) * cols + Math.floor(x / cell);
    const r = pixels[p] ?? 0;
    const g = pixels[p + 1] ?? 0;
    const b = pixels[p + 2] ?? 0;
    if (isMarkedMistake(r, g, b)) marked[slot] = 1;
    else if (isCorrectionInk(r, g, b)) ink[slot] = 1;
  }
  const reach = Math.ceil(Math.max(40, Math.min(width, height) * 0.14) / cell);
  const page = Math.min(width, height);
  const seen = new Uint8Array(marked.length);
  const rings: boolean[] = [];
  const strokes: boolean[] = [];
  for (let start = 0; start < marked.length; start++) {
    if (!marked[start] || seen[start]) continue;
    const queue = [start];
    seen[start] = 1;
    const cells: number[] = [];
    while (queue.length) {
      const current = queue.pop() ?? start;
      cells.push(current);
      const cx = current % cols;
      const cy = Math.floor(current / cols);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const next = ny * cols + nx;
          if (marked[next] && !seen[next]) {
            seen[next] = 1;
            queue.push(next);
          }
        }
      }
    }
    let minX = cols;
    let maxX = 0;
    let minY = rows;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;
    for (const cellIndex of cells) {
      const x = cellIndex % cols;
      const y = Math.floor(cellIndex / cols);
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    const centerX = sumX / cells.length;
    const centerY = sumY / cells.length;
    const bins = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const cellIndex of cells) {
      const angle = Math.atan2(Math.floor(cellIndex / cols) - centerY, (cellIndex % cols) - centerX);
      bins[Math.min(7, Math.floor(((angle + Math.PI) / (2 * Math.PI)) * 8))] = 1;
    }
    let beside = false;
    for (const cellIndex of cells) {
      const x = cellIndex % cols;
      const y = Math.floor(cellIndex / cols);
      for (let dy = -reach; dy <= reach && !beside; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          if (ink[ny * cols + nx]) beside = true;
        }
      }
    }
    const span = Math.max(boxW, boxH) * cell;
    const aspect = Math.max(boxW, boxH) / Math.min(boxW, boxH);
    const directions = bins.reduce((total, bin) => total + bin, 0);
    const ring = cells.length >= 8 && directions >= 6 && aspect < 1.45 && cells.length / (boxW * boxH) >= 0.18 && span >= 16 && span <= page * 0.2;
    if (ring) rings.push(beside);
    else if (cells.length >= 6 && span >= 12) strokes.push(beside);
  }
  const focus = rings.length ? rings : strokes;
  const covered = focus.filter(Boolean).length;
  if (!focus.length || covered === 0) return "not-corrected";
  return covered === focus.length ? "done" : "partial";
}

/** Corrections have to sit on the marked mistakes, not on a blank page or away from those marks. */
export function inspectRgba(pixels: Uint8Array | Uint8ClampedArray, width: number, height: number): PhotoCheck {
  const count = width * height;
  if (width < 40 || height < 40 || pixels.length < count * 4) return check("blank");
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
  if (!mistakes) return check("not-corrected");
  return check(correctionCoverage(pixels, width, height));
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
