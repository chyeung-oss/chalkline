import { decode as decodeJpeg, encode as encodeJpeg } from "jpeg-js";
import { decode as decodePng } from "fast-png";
import { compareClassRoster } from "./scoring";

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
export const CORRECTION_NOT_SUBMITTED = "Not submitted.";
export const CORRECTION_SUBMITTED = "Submitted";
export const CORRECTION_SEEN = "Submitted and seen";
export const CORRECTION_EXCUSED = "No correction needed.";

export type ReviewMark = "red" | "yellow" | "green";

/** The photo check sets the colour. Green means nothing is left to correct. Yellow means only some wrong marks are. */
export function reviewMark(photo: PhotoCheck): ReviewMark {
  if (photo.verdict === "done") return "green";
  if (photo.verdict === "partial") return "yellow";
  return "red";
}

/** The verdict saved with the photo. Reading it does not look at the pixels again. */
export function photoFromVerdict(verdict: string | null): PhotoCheck | null {
  if (verdict !== "blank" && verdict !== "unmarked" && verdict !== "not-corrected" && verdict !== "partial" && verdict !== "done") return null;
  return { blank: verdict === "blank", accepted: verdict === "done" || verdict === "partial", verdict };
}

/** A mark saved on the row wins. Otherwise the saved verdict decides it. */
export function storedMark(mark: string | null, verdict: string | null): ReviewMark {
  if (mark === "red" || mark === "yellow" || mark === "green") return mark;
  const photo = photoFromVerdict(verdict);
  return photo ? reviewMark(photo) : "red";
}

export function correctionPaperStatus(pages: readonly { mark: ReviewMark | null; approved: boolean }[]): "approved" | "redo" | null {
  if (!pages.length) return null;
  return pages.every((page) => page.approved) ? "approved" : "redo";
}

export function correctionStudentLine(status: "approved" | "redo" | "excused" | null): string {
  if (status === "excused") return CORRECTION_EXCUSED;
  if (status === "approved") return CORRECTION_SEEN;
  if (status === "redo") return CORRECTION_SUBMITTED;
  return CORRECTION_NOT_SUBMITTED;
}

/** Calendar day in Hong Kong, YYYY-MM-DD. */
export function hongKongToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * A page is done when it has no wrong mark, or every wrong mark has a correction beside it.
 * A wrong mark is a red cross, a red semi-tick, or red brackets. A page of red ticks needs nothing added.
 * A blank image or the unmarked original is not done.
 * The student note never explains the check and never mentions detention.
 */
export function correctionOutcome(input: { due: string | null; today: string; photo: PhotoCheck | null; excused?: boolean }): {
  detain: boolean;
  reason: HesReason | null;
  studentNote: string | null;
} {
  if (input.excused) return { detain: false, reason: null, studentNote: null };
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

export function groupDetention<T extends { studentId: string; name: string; classNumber: number; classLabel?: string; assessmentId: string; title: string; due: string; line: string }>(rows: readonly T[]) {
  const byStudent = new Map<string, { studentId: string; name: string; classNumber: number; classLabel: string; papers: { assessmentId: string; title: string; due: string; line: string }[] }>();
  for (const row of rows) {
    const paper = { assessmentId: row.assessmentId, title: row.title, due: row.due, line: row.line };
    const existing = byStudent.get(row.studentId);
    if (existing) existing.papers.push(paper);
    else byStudent.set(row.studentId, { studentId: row.studentId, name: row.name, classNumber: row.classNumber, classLabel: row.classLabel ?? "", papers: [paper] });
  }
  return [...byStudent.values()]
    .map((student) => ({ ...student, papers: [...student.papers].sort((a, b) => a.title.localeCompare(b.title)) }))
    .sort((a, b) => compareClassRoster(
      { class_label: a.classLabel, class_number: a.classNumber, name: a.name },
      { class_label: b.classLabel, class_number: b.classNumber, name: b.name },
    ));
}

export function hesTeacherLine(reason: HesReason): string {
  if (reason === "no-upload") return "The deadline passed with no correction photo. This student will be put in HES detention.";
  if (reason === "blank") return "The correction photo is blank. This student will be put in HES detention.";
  if (reason === "unmarked") return "The photo is the unmarked original paper. This student will be put in HES detention.";
  return "The photo does not correct the marked mistakes on the original paper. This student will be put in HES detention.";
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

type RedMark = { x: number; y: number; span: number; kind: "tick" | "cross" | "semi" | "bracket" | "ring" | "other"; beside: boolean };

function farthestCell(fromX: number, fromY: number, cells: number[], cols: number) {
  let best = cells[0] ?? 0;
  let bestDistance = -1;
  for (const cellIndex of cells) {
    const distance = (cellIndex % cols - fromX) ** 2 + (Math.floor(cellIndex / cols) - fromY) ** 2;
    if (distance > bestDistance) {
      bestDistance = distance;
      best = cellIndex;
    }
  }
  return best;
}

function pointSegmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** A cross, a short semi-tick, or a bracket needs a correction. A long tick does not. */
function correctionCoverage(pixels: Uint8Array | Uint8ClampedArray, width: number, height: number): "none" | "done" | "partial" | "not-corrected" {
  const cell = 2;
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
  const marks: RedMark[] = [];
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
    if (cells.length < 8) continue;
    const first = farthestCell(cells[0]! % cols, Math.floor(cells[0]! / cols), cells, cols);
    const endA = farthestCell(first % cols, Math.floor(first / cols), cells, cols);
    const endB = farthestCell(endA % cols, Math.floor(endA / cols), cells, cols);
    const ax = endA % cols;
    const ay = Math.floor(endA / cols);
    const bx = endB % cols;
    const by = Math.floor(endB / cols);
    let vertex = cells[0] ?? 0;
    let vertexDistance = -1;
    for (const cellIndex of cells) {
      const distance = pointSegmentDistance(cellIndex % cols, Math.floor(cellIndex / cols), ax, ay, bx, by);
      if (distance > vertexDistance) {
        vertexDistance = distance;
        vertex = cellIndex;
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
    const centerX = sumX / cells.length;
    const centerY = sumY / cells.length;
    const bins = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const cellIndex of cells) {
      const angle = Math.atan2(Math.floor(cellIndex / cols) - centerY, (cellIndex % cols) - centerX);
      bins[Math.min(7, Math.floor(((angle + Math.PI) / (2 * Math.PI)) * 8))] = 1;
    }
    const span = Math.hypot(ax - bx, ay - by) * cell;
    const boxW = (maxX - minX + 1) * cell;
    const boxH = (maxY - minY + 1) * cell;
    const midX = (ax + bx) / 2;
    const midY = (ay + by) / 2;
    let chordGap = span;
    for (const cellIndex of cells) chordGap = Math.min(chordGap, Math.hypot(cellIndex % cols - midX, Math.floor(cellIndex / cols) - midY) * cell);
    const hook = vertexDistance * cell;
    const directions = bins.reduce((total, bin) => total + bin, 0);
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
    const narrow = Math.min(boxW, boxH);
    const longSide = Math.max(boxW, boxH);
    let emptyRun = 0;
    let run = 0;
    for (let turn = 0; turn < 16; turn++) {
      if (bins[turn % 8]) run = 0;
      else emptyRun = Math.max(emptyRun, ++run);
    }
    const ring = directions >= 7 && emptyRun <= 1 && chordGap > span * 0.18 && longSide < page * 0.35;
    const cross = !ring && chordGap < Math.max(6, span * 0.14) && hook > span * 0.28 && span >= page * 0.04;
    const bracket = !ring && !cross && longSide > narrow * 2.4 && narrow < page * 0.16 && longSide >= page * 0.08 && hook > narrow * 0.4;
    const straight = chordGap < Math.max(8, span * 0.18) && hook < span * 0.24;
    const tick = !ring && !cross && !bracket && straight && span >= page * 0.065;
    const corner = !ring && !cross && !bracket && !tick && span >= page * 0.03 && span < page * 0.12 && hook > span * 0.25 && chordGap > span * 0.1;
    const slash = !ring && !cross && !bracket && !tick && !corner && straight && span >= page * 0.03 && span < page * 0.065;
    const kind = ring ? "ring" : cross ? "cross" : bracket ? "bracket" : tick ? "tick" : corner || slash ? "semi" : "other";
    marks.push({ x: centerX * cell, y: centerY * cell, span, kind: span < page * 0.03 ? "other" : kind, beside });
  }
  const small = marks.filter((mark) => mark.kind !== "tick" && mark.span < page * 0.11);
  const clustered = new Set<RedMark>();
  for (const mark of small) {
    const near = small.filter((other) => Math.hypot(other.x - mark.x, other.y - mark.y) < page * 0.16);
    if (near.length >= 3) for (const other of near) clustered.add(other);
  }
  const rings = marks.filter((mark) => mark.kind === "ring");
  const wrong = marks.filter((mark) => {
    if (mark.kind !== "cross" && mark.kind !== "bracket" && mark.kind !== "semi") return false;
    if (clustered.has(mark)) return false;
    if (rings.some((ring) => ring !== mark && Math.hypot(ring.x - mark.x, ring.y - mark.y) < ring.span * 0.7)) return false;
    if (mark.kind === "semi" && marks.some((tick) => tick.kind === "tick" && Math.hypot(tick.x - mark.x, tick.y - mark.y) < page * 0.12)) return false;
    return true;
  });
  if (!marks.length) return "none";
  if (!wrong.length) return "done";
  const covered = wrong.filter((mark) => mark.beside).length;
  if (covered === 0) return "not-corrected";
  return covered === wrong.length ? "done" : "partial";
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
  const coverage = correctionCoverage(pixels, width, height);
  if (coverage !== "none") return check(coverage);
  return check(mistakes ? "not-corrected" : "unmarked");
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

const PREVIEW_EDGE = 480;

/** A short preview for one opened row. The long side stays within 480 pixels. */
export function smallCorrectionPreview(bytes: Uint8Array): { mime: string; image: string } | null {
  const image = decodeCorrectionImage(bytes);
  if (!image) return null;
  const fitted = fitPreview(image.data, image.width, image.height, PREVIEW_EDGE);
  if (fitted.width === image.width && fitted.height === image.height) {
    const mime = bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : "image/jpeg";
    return { mime, image: bytesToBase64(bytes) };
  }
  const encoded = encodeJpeg({ data: fitted.data, width: fitted.width, height: fitted.height }, 60);
  const data = encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
  return { mime: "image/jpeg", image: bytesToBase64(data) };
}

function fitPreview(data: Uint8Array, width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  if (scale === 1) return { data, width, height };
  const nextWidth = Math.max(1, Math.round(width * scale));
  const nextHeight = Math.max(1, Math.round(height * scale));
  const out = new Uint8Array(nextWidth * nextHeight * 4);
  for (let y = 0; y < nextHeight; y++) {
    const y0 = Math.floor((y * height) / nextHeight);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / nextHeight));
    for (let x = 0; x < nextWidth; x++) {
      const x0 = Math.floor((x * width) / nextWidth);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / nextWidth));
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const index = (yy * width + xx) * 4;
          red += data[index] ?? 0;
          green += data[index + 1] ?? 0;
          blue += data[index + 2] ?? 0;
          count += 1;
        }
      }
      const offset = (y * nextWidth + x) * 4;
      out[offset] = red / count;
      out[offset + 1] = green / count;
      out[offset + 2] = blue / count;
      out[offset + 3] = 255;
    }
  }
  return { data: out, width: nextWidth, height: nextHeight };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
