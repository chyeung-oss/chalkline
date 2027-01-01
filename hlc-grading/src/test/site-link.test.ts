import { describe, expect, it } from "vitest";
import { GRADING_SITE_URL, withGradingSiteLink } from "@/lib/site-link";

describe("student letter site link", () => {
  it("keeps the greeting and footer, and adds the live site once", () => {
    const letter = "Dear CHAN Tai Man,\n\nChapter 1 CQ has been created. You can open the grading portal to see it.\n\nBest regards,\nMr. Yeung";
    const linked = withGradingSiteLink(letter);
    expect(linked).toBe(`Dear CHAN Tai Man,\n\nChapter 1 CQ has been created. You can open the grading portal to see it.\n\n${GRADING_SITE_URL}\n\nBest regards,\nMr. Yeung`);
    expect(linked.startsWith("Dear CHAN Tai Man,")).toBe(true);
    expect(linked.endsWith("Best regards,\nMr. Yeung")).toBe(true);
    expect(withGradingSiteLink(linked)).toBe(linked);
    expect(GRADING_SITE_URL).toBe("https://hlc-grading.vercel.app");
  });
});
