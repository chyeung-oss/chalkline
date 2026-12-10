import { encode as encodeJpeg } from "jpeg-js";
import { decodeCorrectionImage } from "./correction";

/** Chunky cartoon size. Each block is 8 pixels. */
export const PORTRAIT_EDGE = 192;
const GRID = 24;

/** A small bright set. The portrait uses only these colours, never artwork from the game. */
const PALETTE: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [252, 252, 252],
  [224, 32, 32],
  [32, 64, 224],
  [32, 160, 32],
  [240, 208, 32],
  [139, 69, 16],
  [255, 200, 160],
  [224, 144, 96],
  [104, 176, 240],
  [8, 24, 72],
  [240, 112, 144],
];

function nearest(red: number, green: number, blue: number): readonly [number, number, number] {
  let best = PALETTE[0]!;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const colour of PALETTE) {
    const dr = red - colour[0];
    const dg = green - colour[1];
    const db = blue - colour[2];
    const distance = dr * dr + dg * dg + db * db;
    if (distance < bestDistance) {
      best = colour;
      bestDistance = distance;
    }
  }
  return best;
}

function luminance(colour: readonly [number, number, number]): number {
  return colour[0] * 0.3 + colour[1] * 0.59 + colour[2] * 0.11;
}

/** Center-crop, then redraw the photo as a chunky 8-bit cartoon of that same photo. */
export function cartoonPortrait(pixels: Uint8Array, width: number, height: number): Uint8Array {
  const side = Math.min(width, height);
  const originX = Math.floor((width - side) / 2);
  const originY = Math.floor((height - side) / 2);
  const cells: (readonly [number, number, number])[] = [];
  for (let gy = 0; gy < GRID; gy++) {
    const y0 = originY + Math.floor((gy * side) / GRID);
    const y1 = Math.max(y0 + 1, originY + Math.floor(((gy + 1) * side) / GRID));
    for (let gx = 0; gx < GRID; gx++) {
      const x0 = originX + Math.floor((gx * side) / GRID);
      const x1 = Math.max(x0 + 1, originX + Math.floor(((gx + 1) * side) / GRID));
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const index = (y * width + x) * 4;
          red += pixels[index] ?? 0;
          green += pixels[index + 1] ?? 0;
          blue += pixels[index + 2] ?? 0;
          count += 1;
        }
      }
      cells.push(nearest(red / count, green / count, blue / count));
    }
  }
  const inked = cells.slice();
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const here = cells[gy * GRID + gx]!;
      const neighbors = [
        gx + 1 < GRID ? cells[gy * GRID + gx + 1] : null,
        gy + 1 < GRID ? cells[(gy + 1) * GRID + gx] : null,
      ];
      for (const neighbor of neighbors) {
        if (!neighbor) continue;
        const dr = here[0] - neighbor[0];
        const dg = here[1] - neighbor[1];
        const db = here[2] - neighbor[2];
        if (dr * dr + dg * dg + db * db < 28000) continue;
        const darker = luminance(here) <= luminance(neighbor) ? gy * GRID + gx : (neighbor === cells[gy * GRID + gx + 1] ? gy * GRID + gx + 1 : (gy + 1) * GRID + gx);
        inked[darker] = PALETTE[0]!;
      }
    }
  }
  const block = PORTRAIT_EDGE / GRID;
  const out = new Uint8Array(PORTRAIT_EDGE * PORTRAIT_EDGE * 4);
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const colour = inked[gy * GRID + gx]!;
      for (let y = 0; y < block; y++) {
        for (let x = 0; x < block; x++) {
          const index = ((gy * block + y) * PORTRAIT_EDGE + gx * block + x) * 4;
          out[index] = colour[0];
          out[index + 1] = colour[1];
          out[index + 2] = colour[2];
          out[index + 3] = 255;
        }
      }
    }
  }
  return out;
}

/** The stored profile picture. A photo that cannot be read stays unstored. */
export function cartoonPortraitJpeg(bytes: Uint8Array): Uint8Array | null {
  const image = decodeCorrectionImage(bytes);
  if (!image || image.width < 8 || image.height < 8) return null;
  const data = cartoonPortrait(image.data, image.width, image.height);
  const encoded = encodeJpeg({ data, width: PORTRAIT_EDGE, height: PORTRAIT_EDGE }, 80);
  return encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
}
