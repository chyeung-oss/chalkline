import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { decode as decodeJpeg, encode as encodeJpeg } from "jpeg-js";
import { portalRole, studentCanSeePaper } from "@/lib/scoring";
import { PORTRAIT_THUMB_EDGE, portraitThumbCacheKey, portraitThumbJpeg, portraitThumbPath } from "@/lib/portrait";

const migration = readFileSync("supabase/migrations/20261221120000_student_firewall_thumbs.sql", "utf8");

function squareJpeg(edge: number): Uint8Array {
  const data = new Uint8Array(edge * edge * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 20;
    data[i + 1] = 120;
    data[i + 2] = 110;
    data[i + 3] = 255;
  }
  const encoded = encodeJpeg({ data, width: edge, height: edge }, 80);
  return encoded.data instanceof Uint8Array ? encoded.data : new Uint8Array(encoded.data);
}

describe("student access", () => {
  it("keeps teacher tools on the teacher account and hides Daily from students", () => {
    expect(portalRole("chyeung@hlc.edu.hk", { emailVerified: true, google: true }).role).toBe("teacher");
    expect(portalRole("HLC230009@hlc.edu.hk", { emailVerified: true }).role).toBe("student");
    expect(portalRole("math@hlc.edu.hk", { emailVerified: true })).toEqual({ role: "student", studentNumber: "math" });
    expect(portalRole("someone@gmail.com", { emailVerified: true, google: true }).role).toBe("none");
    expect(studentCanSeePaper("DAILY")).toBe(false);
    expect(studentCanSeePaper("MOCK")).toBe(true);
  });

  it("serves a 32px board picture and keys the cache by the updated time", () => {
    const thumb = portraitThumbJpeg(squareJpeg(64));
    expect(thumb).not.toBeNull();
    const decoded = decodeJpeg(thumb!, { useTArray: true });
    expect(decoded.width).toBe(PORTRAIT_THUMB_EDGE);
    expect(decoded.height).toBe(PORTRAIT_THUMB_EDGE);
    expect(thumb!.byteLength).toBeLessThan(squareJpeg(64).byteLength);
    expect(portraitThumbPath("HLC230009")).toBe("hlc230009/portrait-32.jpg");
    expect(portraitThumbCacheKey("HLC230009", "2026-12-21T00:00:00.000Z")).toBe("hlc-portrait-thumb:hlc230009:2026-12-21T00:00:00.000Z");
    expect(portraitThumbCacheKey("HLC230009", "2026-12-21T01:00:00.000Z")).not.toBe(portraitThumbCacheKey("HLC230009", "2026-12-21T00:00:00.000Z"));
  });

  it("keeps the branch rules that block a student from changing marks or reading a full classmate photo", () => {
    expect(migration).toContain("drop policy if exists corrections_self_update");
    expect(migration).toContain("drop policy if exists portraits_object_listed_select");
    expect(migration).toContain("portrait-32.jpg");
    expect(migration).toContain("public.is_teacher() and a.kind = 'DAILY'");
    expect(migration).not.toMatch(/update\s+public\.scores/i);
  });

  it("lets the teacher read a previewed student's portrait and leaves student portrait reads unchanged", () => {
    const preview = readFileSync("supabase/migrations/20261228070000_teacher_preview_portraits.sql", "utf8");
    expect(preview).toContain("portraits_teacher_select");
    expect(preview).toContain("portraits_object_teacher_select");
    expect(preview).toContain("public.is_teacher()");
    expect(preview).not.toMatch(/update\s+public\.scores/i);
    expect(migration).toContain("caller_student_number()");
    expect(migration).toContain("portrait-32.jpg");
  });

  it("adds class Low and High to paper stats and still leaves the practice student out", () => {
    const stats = readFileSync("supabase/migrations/20261228080000_paper_stats_low_high.sql", "utf8");
    expect(stats).toContain("min(p.pct) as low");
    expect(stats).toContain("max(p.pct) as high");
    expect(stats).toContain("practice = false");
    expect(stats).toContain("public.is_teacher() and a.kind = 'DAILY'");
    expect(stats).not.toMatch(/update\s+public\.scores/i);
  });
});
