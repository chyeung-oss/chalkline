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

/** Students have no gender column. Null means the prompt must not choose a girl or boy look. */
export type StoredGender = "girl" | "boy" | null;

const STILL =
  "Clear square still picture, bright rounded Nintendo game-character look, smooth colors, plain background. Not a photograph, not pixel art, and not a video. The face must not copy a real person's selfie.";

/** Prompt for the Pollinations still. A missing gender is not filled in from a name or a photo. */
export function cartoonPrompt(gender: StoredGender): string {
  if (gender === "girl") {
    return `One Nintendo Mario world princess, in the Princess Peach or Princess Daisy look. ${STILL}`;
  }
  if (gender === "boy") {
    return `One Nintendo Mario world character, in the Mario, Luigi, Wario, Waluigi, or Toad look. ${STILL}`;
  }
  return `One original Nintendo Mario world cartoon character. ${STILL}`;
}

function redactSecret(message: string, key: string): string {
  const hidden = key ? message.split(key).join("[redacted]") : message;
  return hidden.replace(/\b(?:sk|pk)_[A-Za-z0-9_-]+/g, "[redacted]");
}

function asJpeg(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return bytes;
  const image = decodeCorrectionImage(bytes);
  if (!image || image.width < 8 || image.height < 8) return null;
  const encoded = encodeJpeg({ data: image.data, width: image.width, height: image.height }, 90);
  return encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
}

/**
 * Ask Pollinations for a Mario-world still. The student photo is not sent, so the face is not copied.
 * The key is read only from the process environment and is never placed in the URL.
 */
export async function pollinationsPortrait(gender: StoredGender): Promise<Uint8Array> {
  const key = process.env["POLLINATIONS_API_KEY"];
  if (!key) throw new Error("Portrait conversion is not configured.");
  const url = new URL(`https://gen.pollinations.ai/image/${encodeURIComponent(cartoonPrompt(gender))}`);
  url.searchParams.set("model", "black-forest-labs/flux.1-schnell");
  url.searchParams.set("width", "1024");
  url.searchParams.set("height", "1024");
  url.searchParams.set("seed", String((crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) % 2147483646 + 1));
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(55_000),
  });
  const body = new Uint8Array(await response.arrayBuffer());
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !type.startsWith("image/")) {
    const detail = redactSecret(new TextDecoder().decode(body).slice(0, 400), key);
    throw new Error(`Pollinations image API returned ${response.status}: ${detail}`);
  }
  const jpeg = asJpeg(body);
  if (!jpeg) throw new Error("Pollinations image API did not return a picture.");
  return jpeg;
}
