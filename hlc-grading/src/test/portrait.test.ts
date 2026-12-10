import { afterEach, describe, expect, it, vi } from "vitest";
import { encode as encodeJpeg, decode as decodeJpeg } from "jpeg-js";
import { PORTRAIT_EDGE, cartoonPrompt, fitPortrait, fitPortraitJpeg, pollinationsPortrait } from "@/lib/portrait";

function fill(width: number, height: number, paint: (x: number, y: number, data: Uint8Array, offset: number) => void) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) paint(x, y, data, (y * width + x) * 4);
  }
  return data;
}

function tinyJpeg(): Uint8Array {
  const photo = fill(8, 8, (_x, _y, data, offset) => {
    data[offset] = 20;
    data[offset + 1] = 140;
    data[offset + 2] = 220;
    data[offset + 3] = 255;
  });
  const encoded = encodeJpeg({ data: photo, width: 8, height: 8 }, 80);
  return encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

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

  it("does not assign Peach or Mario when gender is not stored", () => {
    const prompt = cartoonPrompt(null);
    expect(prompt).toMatch(/Nintendo Mario world/);
    expect(prompt).toMatch(/person in this photo/);
    expect(prompt).toMatch(/uploaded photo/);
    expect(prompt).not.toMatch(/Princess Peach|Daisy|Luigi|Wario|Waluigi|Toad/);
    expect(cartoonPrompt("girl")).toMatch(/Princess Peach/);
    expect(cartoonPrompt("girl")).toMatch(/Daisy/);
    expect(cartoonPrompt("boy")).toMatch(/Luigi/);
    expect(cartoonPrompt("boy")).toMatch(/Wario/);
    expect(cartoonPrompt("boy")).toMatch(/Waluigi/);
    expect(cartoonPrompt("boy")).toMatch(/Toad/);
  });

  it("sends the uploaded photo to the Pollinations edit API", async () => {
    const secret = "unit-test-key";
    vi.stubEnv("POLLINATIONS_API_KEY", secret);
    const photo = tinyJpeg();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("https://gen.pollinations.ai/v1/images/edits");
      expect(String(input)).not.toContain(secret);
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe(`Bearer ${secret}`);
      expect(headers.get("Content-Type")).toBeNull();
      expect(init?.body).toBeInstanceOf(FormData);
      const form = init?.body as FormData;
      expect(form.get("model")).toBe("black-forest-labs/flux.1-kontext-pro");
      expect(form.get("response_format")).toBe("b64_json");
      expect(String(form.get("prompt"))).toMatch(/person in this photo/);
      expect(String(form.get("prompt"))).not.toMatch(/Princess/);
      const image = form.get("image");
      expect(image).toBeInstanceOf(Blob);
      const sent = new Uint8Array(await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(image as Blob);
      }));
      expect(Array.from(sent)).toEqual(Array.from(photo));
      const copy = new ArrayBuffer(photo.byteLength);
      new Uint8Array(copy).set(photo);
      let binary = "";
      new Uint8Array(copy).forEach((byte) => {
        binary += String.fromCharCode(byte);
      });
      return new Response(JSON.stringify({ data: [{ b64_json: btoa(binary) }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const still = await pollinationsPortrait(null, photo, "image/jpeg");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(still[0]).toBe(0xff);
    expect(still[1]).toBe(0xd8);
  });

  it("reports a rejected Pollinations response without the key", async () => {
    const secret = "unit-test-key";
    vi.stubEnv("POLLINATIONS_API_KEY", secret);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(`invalid key ${secret}`, { status: 401, headers: { "content-type": "application/json" } })));
    const photo = tinyJpeg();
    await expect(pollinationsPortrait(null, photo, "image/jpeg")).rejects.toThrow(/Pollinations image API returned 401/);
    await expect(pollinationsPortrait(null, photo, "image/jpeg")).rejects.toThrow(/\[redacted\]/);
    try {
      await pollinationsPortrait(null, photo, "image/jpeg");
    } catch (error) {
      expect(String(error)).not.toContain(secret);
    }
  });

  it("does not call Pollinations when the env key is missing", async () => {
    vi.stubEnv("POLLINATIONS_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(pollinationsPortrait(null, tinyJpeg(), "image/jpeg")).rejects.toThrow("Portrait conversion is not configured.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not call Pollinations without the uploaded photo", async () => {
    vi.stubEnv("POLLINATIONS_API_KEY", "unit-test-key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(pollinationsPortrait(null, new Uint8Array(), "image/jpeg")).rejects.toThrow("Could not read that photo.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
