import { describe, expect, it } from "vitest";
import { encode as encodeJpeg, decode as decodeJpeg } from "jpeg-js";
import { PORTRAIT_EDGE, characterChoice, fitPortrait, fitPortraitJpeg, portraitJpeg, readsAsGirl } from "@/lib/portrait";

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

  it("replaces the photo with a character still", () => {
    const boy = fill(80, 80, (x, y, data, offset) => {
      const face = Math.hypot(x - 40, y - 34) < 22;
      data[offset] = face ? 214 : 210;
      data[offset + 1] = face ? 164 : 210;
      data[offset + 2] = face ? 132 : 210;
      data[offset + 3] = 255;
    });
    const girl = fill(80, 80, (x, y, data, offset) => {
      const hair = x < 14 || x > 65;
      data[offset] = hair ? 30 : 220;
      data[offset + 1] = hair ? 24 : 190;
      data[offset + 2] = hair ? 20 : 170;
      data[offset + 3] = 255;
    });
    expect(readsAsGirl(boy, 80, 80)).toBe(false);
    expect(readsAsGirl(girl, 80, 80)).toBe(true);
    expect(["mario", "luigi", "wario", "waluigi", "toad"]).toContain(characterChoice("math", boy, 80, 80));
    expect(["peach", "daisy"]).toContain(characterChoice("math", girl, 80, 80));
    const encoded = encodeJpeg({ data: boy, width: 80, height: 80 }, 90);
    const bytes = encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
    const still = portraitJpeg(bytes, "math");
    const crop = fitPortraitJpeg(bytes);
    expect(still?.[0]).toBe(0xff);
    expect(still?.[1]).toBe(0xd8);
    expect(still).not.toEqual(crop);
    const raw = decodeJpeg(still!, { useTArray: true, formatAsRGBA: true });
    expect(raw.width).toBe(PORTRAIT_EDGE);
    const face = (raw.data[(500 * PORTRAIT_EDGE + 500) * 4] ?? 0) + (raw.data[(500 * PORTRAIT_EDGE + 500) * 4 + 1] ?? 0);
    expect(face).not.toBe(214 + 164);
  });
});
