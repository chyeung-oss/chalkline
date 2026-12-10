import { encode as encodeJpeg } from "jpeg-js";
import { decodeCorrectionImage } from "./correction";

/** Profile pictures are a sharp square. The old 24-block redraw is not used. */
export const PORTRAIT_EDGE = 1080;

const AVATAR_PROMPT = [
  "Colorful cartoon portrait. Clean illustration, smooth edges, high resolution. Not pixel art and not an 8-bit mosaic.",
  "Portrait of the person from the reference image. Preserve identity: face shape, age, ethnicity, hair, distinguishing features. Apply the style's palette, lighting, and composition to the surrounding environment and clothing — but the face stays recognizably the same person.",
  "Framing: tight headshot — face fills 60-70% of frame, top of head near frame edge, shoulders cropped at the bottom. Minimal background.",
  "Aspect ratio: 1:1",
  "Size: 1080×1080",
].join("\n\n");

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

/** Center-crop and scale the photo to a sharp square. This is the picture the avatar step starts from. */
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

/**
 * Avatar-maker cartoon: one square, identity kept, nano-banana-pro.
 * A missing key or a failed call returns null so the sharp photo can still be stored.
 */
export async function avatarMakerCartoon(jpeg: Uint8Array): Promise<Uint8Array | null> {
  const key = process.env["GEMINI_API_KEY"];
  if (!key) return null;
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(60_000),
    body: JSON.stringify({
      contents: [{
        parts: [
          { inline_data: { mime_type: "image/jpeg", data: Buffer.from(jpeg).toString("base64") } },
          { text: AVATAR_PROMPT },
        ],
      }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
        imageConfig: { aspectRatio: "1:1", imageSize: "1K" },
      },
    }),
  });
  if (!response.ok) return null;
  const body = await response.json() as {
    candidates?: { content?: { parts?: { inline_data?: { data?: string }; inlineData?: { data?: string } }[] } }[];
  };
  const parts = body.candidates?.[0]?.content?.parts ?? [];
  const raw = parts.map((part) => part.inline_data?.data ?? part.inlineData?.data).find((item): item is string => !!item);
  if (!raw) return null;
  const drawn = Buffer.from(raw, "base64");
  return fitPortraitJpeg(new Uint8Array(drawn));
}

/** The stored profile picture. Cartoon when the avatar model is available, otherwise the sharp square photo. */
export async function portraitJpeg(bytes: Uint8Array): Promise<Uint8Array | null> {
  const fitted = fitPortraitJpeg(bytes);
  if (!fitted) return null;
  const cartoon = await avatarMakerCartoon(fitted);
  return cartoon ?? fitted;
}
