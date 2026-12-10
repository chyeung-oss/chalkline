import { describe, expect, it } from "vitest";
import { encode as encodeJpeg, decode as decodeJpeg } from "jpeg-js";
import { PORTRAIT_EDGE, fitPortrait, fitPortraitJpeg } from "@/lib/portrait";

function fill(width: number, height: number, paint: (x: number, y: number, data: Uint8Array, offset: number) => void) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) paint(x, y, data, (y * width + x) * 4);
  }
  return data;
}

describe("profile picture", () => {
  it("keeps a sharp square instead of a handful of colour blocks", () => {
    const photo = fill(48, 24, (x, y, data, offset) => {
      data[offset] = x * 5;
      data[offset + 1] = y * 8;
      data[offset + 2] = 40 + x;
      data[offset + 3] = 255;
    });
    const square = fitPortrait(photo, 48, 24);
    expect(square).toHaveLength(PORTRAIT_EDGE * PORTRAIT_EDGE * 4);
    const colours = new Set<string>();
    for (let i = 0; i < square.length; i += 4 * 40) colours.add(`${square[i]},${square[i + 1]},${square[i + 2]}`);
    expect(colours.size).toBeGreaterThan(12);
  });

  it("stores that square as a jpeg", () => {
    const photo = fill(32, 32, (x, _y, data, offset) => {
      data[offset] = x < 16 ? 220 : 20;
      data[offset + 2] = x < 16 ? 10 : 220;
      data[offset + 3] = 255;
    });
    const encoded = encodeJpeg({ data: photo, width: 32, height: 32 }, 90);
    const bytes = encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
    const jpeg = fitPortraitJpeg(bytes);
    expect(jpeg?.[0]).toBe(0xff);
    expect(jpeg?.[1]).toBe(0xd8);
    const raw = decodeJpeg(jpeg!, { useTArray: true, formatAsRGBA: true });
    expect(raw.width).toBe(PORTRAIT_EDGE);
    expect(raw.height).toBe(PORTRAIT_EDGE);
    expect(fitPortraitJpeg(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
