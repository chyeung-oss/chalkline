import { encode as encodeJpeg } from "jpeg-js";
import { decodeCorrectionImage } from "./correction";

/** Working size of a profile picture. The stored picture is a Mario-style still, not this crop. */
export const PORTRAIT_EDGE = 1080;

function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

function sample(pixels: Uint8Array, width: number, height: number, x: number, y: number): [number, number, number] {
  const x0 = clamp(Math.floor(x), width - 1);
  const y0 = clamp(Math.floor(y), height - 1);
  const x1 = clamp(x0 + 1, width - 1);
  const y1 = clamp(y0 + 1, height - 1);
  const tx = x - Math.floor(x);
  const ty = y - Math.floor(y);
  const at = (px: number, py: number) => {
    const index = (py * width + px) * 4;
    return [pixels[index] ?? 0, pixels[index + 1] ?? 0, pixels[index + 2] ?? 0] as const;
  };
  const a = at(x0, y0);
  const b = at(x1, y0);
  const c = at(x0, y1);
  const d = at(x1, y1);
  const mix = (i: 0 | 1 | 2) => {
    const top = a[i] * (1 - tx) + b[i] * tx;
    const bottom = c[i] * (1 - tx) + d[i] * tx;
    return Math.round(top * (1 - ty) + bottom * ty);
  };
  return [mix(0), mix(1), mix(2)];
}

/** Center-crop and scale the photo to a sharp square. */
export function fitPortrait(pixels: Uint8Array, width: number, height: number): Uint8Array {
  const side = Math.min(width, height);
  const originX = (width - side) / 2;
  const originY = (height - side) / 2;
  const out = new Uint8Array(PORTRAIT_EDGE * PORTRAIT_EDGE * 4);
  for (let y = 0; y < PORTRAIT_EDGE; y++) {
    const sy = originY + ((y + 0.5) * side) / PORTRAIT_EDGE - 0.5;
    for (let x = 0; x < PORTRAIT_EDGE; x++) {
      const sx = originX + ((x + 0.5) * side) / PORTRAIT_EDGE - 0.5;
      const [red, green, blue] = sample(pixels, width, height, sx, sy);
      const index = (y * PORTRAIT_EDGE + x) * 4;
      out[index] = red;
      out[index + 1] = green;
      out[index + 2] = blue;
      out[index + 3] = 255;
    }
  }
  return out;
}

function jpegBytes(data: Uint8Array, quality: number): Uint8Array {
  const encoded = encodeJpeg({ data, width: PORTRAIT_EDGE, height: PORTRAIT_EDGE }, quality);
  return encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
}

export function fitPortraitJpeg(bytes: Uint8Array): Uint8Array | null {
  const image = decodeCorrectionImage(bytes);
  if (!image || image.width < 8 || image.height < 8) return null;
  return jpegBytes(fitPortrait(image.data, image.width, image.height), 90);
}

type RGB = readonly [number, number, number];
export type WorldCharacter = "mario" | "luigi" | "wario" | "waluigi" | "toad" | "peach" | "daisy";

const BOYS: readonly WorldCharacter[] = ["mario", "luigi", "wario", "waluigi", "toad"];
const GIRLS: readonly WorldCharacter[] = ["peach", "daisy"];

function hashText(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** Long dark hair on both sides of the face reads as a girl. The face itself is not copied. */
export function readsAsGirl(pixels: Uint8Array, width: number, height: number): boolean {
  const side = Math.min(width, height);
  const originX = (width - side) / 2;
  const originY = (height - side) / 2;
  const darkShare = (fromLeft: boolean) => {
    let dark = 0;
    let seen = 0;
    const band = Math.max(2, Math.floor(side * 0.14));
    for (let y = Math.floor(side * 0.36); y < Math.floor(side * 0.78); y += 2) {
      for (let x = 0; x < band; x += 2) {
        const sx = originX + (fromLeft ? x : side - 1 - x);
        const index = ((originY + y) * width + sx) * 4;
        const luma = ((pixels[index] ?? 0) + (pixels[index + 1] ?? 0) + (pixels[index + 2] ?? 0)) / 3;
        if (luma < 72) dark += 1;
        seen += 1;
      }
    }
    return seen === 0 ? 0 : dark / seen;
  };
  return darkShare(true) > 0.42 && darkShare(false) > 0.42;
}

/** Girls are Peach or Daisy. Boys are Mario, Luigi, Wario, Waluigi, or Toad. */
export function characterChoice(studentNumber: string, pixels: Uint8Array, width: number, height: number): WorldCharacter {
  const girls = readsAsGirl(pixels, width, height);
  const set = girls ? GIRLS : BOYS;
  return set[hashText(studentNumber || "student") % set.length] ?? set[0]!;
}

function blend(data: Uint8Array, x: number, y: number, color: RGB, cover: number) {
  if (cover <= 0.01 || x < 0 || y < 0 || x >= PORTRAIT_EDGE || y >= PORTRAIT_EDGE) return;
  const index = (y * PORTRAIT_EDGE + x) * 4;
  const keep = 1 - cover;
  data[index] = Math.round((data[index] ?? 0) * keep + color[0] * cover);
  data[index + 1] = Math.round((data[index + 1] ?? 0) * keep + color[1] * cover);
  data[index + 2] = Math.round((data[index + 2] ?? 0) * keep + color[2] * cover);
  data[index + 3] = 255;
}

function fillEllipse(data: Uint8Array, cx: number, cy: number, rx: number, ry: number, color: RGB) {
  const aa = 1.6 / Math.min(rx, ry);
  const x0 = Math.max(0, Math.floor(cx - rx - 2));
  const x1 = Math.min(PORTRAIT_EDGE - 1, Math.ceil(cx + rx + 2));
  const y0 = Math.max(0, Math.floor(cy - ry - 2));
  const y1 = Math.min(PORTRAIT_EDGE - 1, Math.ceil(cy + ry + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
      const cover = clamp((1 + aa - dist) / (2 * aa), 1);
      if (cover > 0) blend(data, x, y, color, cover);
    }
  }
}

function fill(data: Uint8Array, color: RGB) {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = color[0];
    data[i + 1] = color[1];
    data[i + 2] = color[2];
    data[i + 3] = 255;
  }
}

function eyes(data: Uint8Array, y: number, gap: number, scale: number) {
  for (const side of [-1, 1]) {
    const x = 540 + side * gap;
    fillEllipse(data, x, y, 46 * scale, 58 * scale, [255, 255, 255]);
    fillEllipse(data, x + side * 4, y + 4, 22 * scale, 28 * scale, [42, 86, 176]);
    fillEllipse(data, x + side * 6, y + 8, 12 * scale, 14 * scale, [20, 20, 28]);
    fillEllipse(data, x - side * 8, y - 16, 8 * scale, 8 * scale, [255, 255, 255]);
  }
}

function mustache(data: Uint8Array, y: number, color: RGB, wide: number, lift: number) {
  fillEllipse(data, 540, y, 36, 22, color);
  fillEllipse(data, 540 - 70 * wide, y + lift, 78 * wide, 28, color);
  fillEllipse(data, 540 + 70 * wide, y + lift, 78 * wide, 28, color);
}

/** A clear character still. The photo is not painted into the face. */
export function drawCharacter(kind: WorldCharacter): Uint8Array {
  const data = new Uint8Array(PORTRAIT_EDGE * PORTRAIT_EDGE * 4);
  const skin: RGB = [248, 196, 148];
  const boy = kind === "mario" || kind === "luigi" || kind === "wario" || kind === "waluigi" || kind === "toad";
  const bg: RGB = kind === "peach" ? [255, 214, 230] : kind === "daisy" ? [255, 228, 160] : kind === "luigi" ? [186, 230, 176] : kind === "wario" ? [255, 236, 150] : kind === "waluigi" ? [214, 196, 240] : [126, 198, 255];
  fill(data, bg);
  if (!boy) {
    const dress: RGB = kind === "peach" ? [244, 128, 180] : [245, 176, 48];
    const hair: RGB = kind === "peach" ? [246, 214, 96] : [196, 106, 42];
    fillEllipse(data, 540, 860, 340, 280, dress);
    fillEllipse(data, 540, 700, 150, 90, [255, 236, 214]);
    fillEllipse(data, 390, 520, 70, 200, hair);
    fillEllipse(data, 690, 520, 70, 200, hair);
    fillEllipse(data, 540, 430, 210, 230, skin);
    fillEllipse(data, 540, 250, 230, 150, hair);
    fillEllipse(data, 430, 300, 40, 50, [255, 228, 120]);
    fillEllipse(data, 650, 300, 40, 50, [255, 228, 120]);
    if (kind === "daisy") fillEllipse(data, 730, 250, 36, 36, [255, 255, 255]);
    fillEllipse(data, 730, kind === "daisy" ? 250 : 220, 18, 18, kind === "daisy" ? [245, 176, 48] : [255, 214, 64]);
    eyes(data, 430, 78, 1);
    fillEllipse(data, 540, 490, 28, 22, [232, 150, 130]);
    fillEllipse(data, 540, 540, 36, 16, [196, 64, 96]);
    return data;
  }
  if (kind === "toad") {
    fillEllipse(data, 540, 900, 280, 220, [232, 64, 72]);
    fillEllipse(data, 430, 820, 70, 70, [255, 255, 255]);
    fillEllipse(data, 650, 820, 70, 70, [255, 255, 255]);
    fillEllipse(data, 540, 560, 160, 120, skin);
    fillEllipse(data, 540, 340, 280, 220, [255, 250, 246]);
    for (const [x, y] of [[400, 240], [540, 180], [680, 250], [470, 360], [640, 340]] as const) fillEllipse(data, x, y, 48, 42, [226, 48, 58]);
    eyes(data, 560, 70, 1.05);
    fillEllipse(data, 540, 630, 26, 20, [232, 150, 130]);
    fillEllipse(data, 540, 680, 40, 16, [196, 64, 96]);
    return data;
  }
  const cap: RGB = kind === "luigi" ? [42, 168, 64] : kind === "wario" ? [248, 208, 48] : kind === "waluigi" ? [92, 40, 150] : [229, 37, 33];
  const shirt = cap;
  const overalls: RGB = kind === "wario" ? [124, 58, 168] : kind === "waluigi" ? [38, 32, 48] : [24, 126, 214];
  const tall = kind === "waluigi" ? 1.12 : kind === "wario" ? 0.92 : 1;
  fillEllipse(data, 540, 980, 360, 260, overalls);
  fillEllipse(data, 390, 860, 90, 70, shirt);
  fillEllipse(data, 690, 860, 90, 70, shirt);
  fillEllipse(data, 300, 900, 70, 56, [255, 255, 255]);
  fillEllipse(data, 780, 900, 70, 56, [255, 255, 255]);
  fillEllipse(data, 540, 760, 70, 80, skin);
  fillEllipse(data, 540, 500, 230, 250 * tall, skin);
  fillEllipse(data, 540, 300, 250, 160, cap);
  fillEllipse(data, 540, 390, 270, 36, cap);
  fillEllipse(data, 470, 250, 54, 54, [255, 255, 255]);
  eyes(data, 470, 82, tall > 1 ? 0.92 : 1);
  fillEllipse(data, 540, 545, kind === "wario" ? 46 : 34, kind === "wario" ? 40 : 30, [236, 164, 120]);
  mustache(data, 590, [74, 44, 34], kind === "wario" ? 1.15 : 1, kind === "waluigi" ? -18 : 8);
  return data;
}

/** The stored profile picture. The photo only chooses Peach or Daisy, or a boy from the Mario set. */
export function portraitJpeg(bytes: Uint8Array, studentNumber = ""): Uint8Array | null {
  const image = decodeCorrectionImage(bytes);
  if (!image || image.width < 8 || image.height < 8) return null;
  return jpegBytes(drawCharacter(characterChoice(studentNumber, image.data, image.width, image.height)), 90);
}
