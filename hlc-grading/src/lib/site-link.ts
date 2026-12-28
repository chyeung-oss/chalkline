/** Live grading site. Student letters include this address so the portal is easy to open. */
export const GRADING_SITE_URL = "https://hlc-grading.vercel.app";

const LETTER_FOOTER = "Best regards,\nMr. Yeung";

/** Keep the greeting and footer. Put the site link just above Best regards. */
export function withGradingSiteLink(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").trimEnd();
  if (normalized.includes(GRADING_SITE_URL)) return normalized;
  if (normalized.endsWith(LETTER_FOOTER)) {
    const head = normalized.slice(0, -LETTER_FOOTER.length).trimEnd();
    return `${head}\n\n${GRADING_SITE_URL}\n\n${LETTER_FOOTER}`;
  }
  return `${normalized}\n\n${GRADING_SITE_URL}`;
}
