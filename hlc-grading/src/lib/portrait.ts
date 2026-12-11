import { encode as encodeJpeg } from "jpeg-js";
import { decodeCorrectionImage } from "./correction";

/** Working size of a profile picture. The stored picture is the cartoon returned for the upload, not this crop. */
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

/** Prompt for the Pollinations edit. The uploaded photo is the image input. */
export function cartoonPrompt(): string {
  return "A cartoon profile picture that looks like the person in this photo. Face size, face position, and the other facial features follow the photo. The character is happier, energetic, and smiling. Whether the mouth is open or closed follows the photo. Do not copy sleepy eyes or a blank expression.";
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

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * Send the uploaded photo to the Pollinations image edit API and return its cartoon JPEG.
 * The key is read only from the process environment and is never placed in the URL.
 */
export async function pollinationsPortrait(photo: Uint8Array, mime: "image/jpeg" | "image/png"): Promise<Uint8Array> {
  if (photo.byteLength < 8) throw new Error("Could not read that photo.");
  const key = process.env["POLLINATIONS_API_KEY"];
  if (!key) throw new Error("Portrait conversion is not configured.");
  const copy = new ArrayBuffer(photo.byteLength);
  new Uint8Array(copy).set(photo);
  const form = new FormData();
  form.append("image", new Blob([copy], { type: mime }), mime === "image/png" ? "portrait.png" : "portrait.jpg");
  form.append("prompt", cartoonPrompt());
  form.append("model", "black-forest-labs/flux.1-kontext-pro");
  form.append("size", "1024x1024");
  form.append("response_format", "b64_json");
  const response = await fetch("https://gen.pollinations.ai/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(55_000),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Pollinations image API returned ${response.status}: ${redactSecret(text.slice(0, 400), key)}`);
  }
  let encoded = "";
  try {
    const parsed = JSON.parse(text) as { data?: { b64_json?: string }[] };
    encoded = parsed.data?.[0]?.b64_json ?? "";
  } catch {
    encoded = "";
  }
  const jpeg = encoded ? asJpeg(decodeBase64(encoded)) : null;
  if (!jpeg) throw new Error("Pollinations image API did not return a picture.");
  return jpeg;
}
