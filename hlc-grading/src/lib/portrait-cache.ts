import { portraitThumbCacheKey } from "@/lib/portrait";

const memory = new Map<string, string>();

function bytesFromBase64(image: string): Uint8Array {
  const binary = atob(image);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64FromBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Reuse a 32px portrait until that student's updated time changes. */
export async function readPortraitThumbCache(studentNumber: string, updatedAt: string): Promise<string | null> {
  const key = portraitThumbCacheKey(studentNumber, updatedAt);
  const hit = memory.get(key);
  if (hit) return hit;
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open("hlc-portrait-thumbs");
    const stored = await cache.match(key);
    if (!stored) return null;
    const image = base64FromBytes(new Uint8Array(await stored.arrayBuffer()));
    memory.set(key, image);
    return image;
  } catch {
    return null;
  }
}

export async function writePortraitThumbCache(studentNumber: string, updatedAt: string, image: string): Promise<void> {
  const key = portraitThumbCacheKey(studentNumber, updatedAt);
  memory.set(key, image);
  if (typeof caches === "undefined") return;
  try {
    const cache = await caches.open("hlc-portrait-thumbs");
    const bytes = bytesFromBase64(image);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    await cache.put(key, new Response(copy.buffer, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" } }));
  } catch {
    // The in-memory copy is enough for this visit.
  }
}
