import { describe, expect, it } from "vitest";
import { encode as encodeJpeg } from "jpeg-js";
import { PORTRAIT_EDGE, cartoonPortrait, cartoonPortraitJpeg } from "@/lib/portrait";

function fill(width: number, height: number, paint: (x: number, y: number, data: Uint8Array, offset: number) => void) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) paint(x, y, data, (y * width + x) * 4);
  }
  return data;
}

function colours(data: Uint8Array, edge: number) {
  const found = new Set<string>();
  const block = edge / 24;
  for (let y = 0; y < edge; y += block) {
    for (let x = 0; x < edge; x += block) {
      const index = (y * edge + x) * 4;
      found.add(`${data[index]},${data[index + 1]},${data[index + 2]}`);
    }
  }
  return found;
}

describe("cartoon profile picture", () => {
  it("redraws a photo as a square chunky cartoon in a small palette", () => {
    const photo = fill(40, 20, (x, _y, data, offset) => {
      data[offset] = x < 20 ? 220 : 20;
      data[offset + 1] = x < 20 ? 10 : 40;
      data[offset + 2] = x < 20 ? 10 : 220;
      data[offset + 3] = 255;
    });
    const cartoon = cartoonPortrait(photo, 40, 20);
    expect(cartoon).toHaveLength(PORTRAIT_EDGE * PORTRAIT_EDGE * 4);
    const used = colours(cartoon, PORTRAIT_EDGE);
    expect(used.size).toBeGreaterThan(1);
    expect(used.size).toBeLessThanOrEqual(12);
    expect(used.has("224,32,32") || used.has("0,0,0")).toBe(true);
    expect(used.has("32,64,224") || used.has("0,0,0")).toBe(true);
  });

  it("stores a jpeg of that cartoon", () => {
    const photo = fill(32, 32, (_x, _y, data, offset) => {
      data[offset] = 220;
      data[offset + 3] = 255;
    });
    const encoded = encodeJpeg({ data: photo, width: 32, height: 32 }, 90);
    const bytes = encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
    const jpeg = cartoonPortraitJpeg(bytes);
    expect(jpeg?.[0]).toBe(0xff);
    expect(jpeg?.[1]).toBe(0xd8);
    expect(cartoonPortraitJpeg(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
