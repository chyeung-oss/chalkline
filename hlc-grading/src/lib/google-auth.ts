import { isRequizPaper, requizMessage, SCHOOL_DOMAIN, TEACHER_EMAIL } from "./scoring";

/** Public client id already used by HLC Grading sign-in. The client secret stays in Supabase. */
export const HLC_GOOGLE_CLIENT_ID = "193381615172-cp7orlua62r474rsfg5daojjbc1bproc.apps.googleusercontent.com";
export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";

const PENDING = "hlc-requiz-confirmed-send";
const TEN_MINUTES = 10 * 60 * 1000;

export type MailPair = { assessmentId: string; studentId: string };
export type OutboundMail = { to: string; name: string; titles: string[]; keys: string[]; from: string; subject: string; text: string };
export type MailResult =
  | { ok: true; needsConsent: false; sent: number }
  | { ok: false; needsConsent: boolean; sent: number; blocked: string };

type TokenInfo = { email?: unknown; email_verified?: unknown; scope?: unknown; aud?: unknown; azp?: unknown };

/** Student sign-in. This request does not include permission to send mail. */
export function studentSignInOptions(origin: string) {
  return {
    provider: "google" as const,
    options: {
      redirectTo: origin,
      queryParams: { hd: SCHOOL_DOMAIN },
    },
  };
}

/** Shown only after the teacher confirms a re-quiz send. */
export function teacherMailConsent(origin: string) {
  return {
    provider: "google" as const,
    options: {
      redirectTo: `${origin}/requiz`,
      scopes: GMAIL_SEND_SCOPE,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
        include_granted_scopes: "true",
        hd: SCHOOL_DOMAIN,
        login_hint: TEACHER_EMAIL,
      },
    },
  };
}

/** Same teacher mail permission, returning to Data Entry. Students are not asked. */
export function teacherGradeMailConsent(origin: string) {
  return {
    provider: "google" as const,
    options: {
      redirectTo: `${origin}/entry`,
      scopes: GMAIL_SEND_SCOPE,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
        include_granted_scopes: "true",
        hd: SCHOOL_DOMAIN,
        login_hint: TEACHER_EMAIL,
      },
    },
  };
}

export function gmailGrant(info: TokenInfo): { ok: true } | { ok: false; needsConsent: true; blocked: string } {
  const email = String(info.email ?? "").trim().toLowerCase();
  const verified = info.email_verified === true || info.email_verified === "true";
  const scopes = String(info.scope ?? "").split(/\s+/).filter(Boolean);
  const aud = String(info.aud ?? "");
  const azp = String(info.azp ?? "");
  const audienceOk = (aud === HLC_GOOGLE_CLIENT_ID || azp === HLC_GOOGLE_CLIENT_ID)
    && (!aud || aud === HLC_GOOGLE_CLIENT_ID)
    && (!azp || azp === HLC_GOOGLE_CLIENT_ID);
  if (email !== TEACHER_EMAIL || !verified) {
    return { ok: false, needsConsent: true, blocked: "Mail can only be sent as chyeung@hlc.edu.hk." };
  }
  if (!audienceOk) {
    return { ok: false, needsConsent: true, blocked: "Google signed this mail permission for a different app." };
  }
  if (!scopes.includes(GMAIL_SEND_SCOPE)) {
    return { ok: false, needsConsent: true, blocked: "Google has not allowed sending mail yet. Approve that for chyeung@hlc.edu.hk." };
  }
  return { ok: true };
}

export function gmailRaw(message: { from: string; to: string; subject: string; text: string }) {
  const clean = (value: string) => value.replace(/[\r\n]+/g, " ").trim();
  return [
    `From: ${clean(message.from)}`,
    `To: ${clean(message.to)}`,
    `Subject: ${clean(message.subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    message.text.replace(/\r?\n/g, "\r\n"),
  ].join("\r\n");
}

export function encodeGmailRaw(raw: string) {
  const bytes = new TextEncoder().encode(raw);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function studentAddress(address: string) {
  const email = address.trim().toLowerCase();
  if (email === TEACHER_EMAIL) return false;
  if (email === "math@hlc.edu.hk") return true;
  return /^(?:hlc\d+|\d+)@hlc\.edu\.hk$/i.test(email);
}

function classStudentAddress(address: string) {
  const email = address.trim().toLowerCase();
  if (email === "math@hlc.edu.hk") return false;
  return studentAddress(email);
}

function googleText(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const error = "error" in body ? body.error : null;
  if (typeof error === "string") {
    const description = "error_description" in body ? body.error_description : "";
    return `${error} ${typeof description === "string" ? description : ""}`.trim();
  }
  if (!error || typeof error !== "object") return "";
  const record = error as { message?: unknown; status?: unknown; errors?: { message?: unknown; reason?: unknown }[]; details?: { reason?: unknown }[] };
  return [record.message, record.status, record.errors?.[0]?.reason, record.errors?.[0]?.message, record.details?.find((detail) => detail.reason)?.reason]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ");
}

/** Google's own "API disabled" sentence is longer than a short screen message, so say it plainly. */
function googleFailure(body: unknown): string {
  const text = googleText(body).replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  if (!text || /ya29\.|access_token|client_secret/i.test(text)) return "Google refused to send the message.";
  if (/has not been used in project|SERVICE_DISABLED|accessNotConfigured|is disabled/i.test(text)) {
    return "Gmail is turned off for this app, so the letter was not sent.";
  }
  return text.slice(0, 180);
}

export type GradeOutboundMail = { to: string; from: string; subject: string; text: string };

export async function deliverGradeMail(messages: GradeOutboundMail[], accessToken: string, fetcher: typeof fetch): Promise<MailResult> {
  if (!messages.length) return { ok: false, needsConsent: false, sent: 0, blocked: "No class email is waiting." };
  for (const message of messages) {
    if (message.from !== TEACHER_EMAIL || !classStudentAddress(message.to) || !message.subject.trim() || !message.text.trim()) {
      return { ok: false, needsConsent: false, sent: 0, blocked: "Only class student addresses can be emailed." };
    }
  }
  let info: TokenInfo;
  try {
    const infoRes = await fetcher("https://oauth2.googleapis.com/tokeninfo", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ access_token: accessToken }),
    });
    if (!infoRes.ok) {
      return { ok: false, needsConsent: true, sent: 0, blocked: "Google has not allowed sending mail yet. Approve that for chyeung@hlc.edu.hk." };
    }
    info = await infoRes.json() as TokenInfo;
  } catch {
    return { ok: false, needsConsent: false, sent: 0, blocked: "Could not reach Google to check the mail permission." };
  }
  const grant = gmailGrant(info);
  if (!grant.ok) return { ok: false, needsConsent: true, sent: 0, blocked: grant.blocked };

  let sent = 0;
  for (const message of messages) {
    const raw = encodeGmailRaw(gmailRaw({ from: TEACHER_EMAIL, to: message.to, subject: message.subject, text: message.text }));
    try {
      const res = await fetcher("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ raw }),
      });
      if (!res.ok) {
        const blocked = googleFailure(await res.json().catch(() => null));
        return { ok: false, needsConsent: false, sent, blocked };
      }
      sent += 1;
    } catch {
      return { ok: false, needsConsent: false, sent, blocked: sent ? `Sent ${sent}, then Gmail could not be reached.` : "Could not reach Gmail." };
    }
  }
  return { ok: true, needsConsent: false, sent };
}

export async function deliverRequizMail(messages: OutboundMail[], accessToken: string, fetcher: typeof fetch): Promise<MailResult> {
  if (!messages.length) return { ok: false, needsConsent: false, sent: 0, blocked: "Choose at least one student." };
  for (const message of messages) {
    if (message.from !== TEACHER_EMAIL || !studentAddress(message.to) || message.titles.length === 0 || message.titles.some((title) => !isRequizPaper(title))) {
      return { ok: false, needsConsent: false, sent: 0, blocked: "Only selected student addresses can be emailed." };
    }
  }
  let info: TokenInfo;
  try {
    const infoRes = await fetcher("https://oauth2.googleapis.com/tokeninfo", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ access_token: accessToken }),
    });
    if (!infoRes.ok) {
      return { ok: false, needsConsent: true, sent: 0, blocked: "Google has not allowed sending mail yet. Approve that for chyeung@hlc.edu.hk." };
    }
    info = await infoRes.json() as TokenInfo;
  } catch {
    return { ok: false, needsConsent: false, sent: 0, blocked: "Could not reach Google to check the mail permission." };
  }
  const grant = gmailGrant(info);
  if (!grant.ok) return { ok: false, needsConsent: true, sent: 0, blocked: grant.blocked };

  let sent = 0;
  for (const message of messages) {
    const note = requizMessage(message.name, message.titles);
    const raw = encodeGmailRaw(gmailRaw({ from: TEACHER_EMAIL, to: message.to, subject: note.subject, text: note.text }));
    try {
      const res = await fetcher("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ raw }),
      });
      if (!res.ok) {
        const blocked = googleFailure(await res.json().catch(() => null));
        return { ok: false, needsConsent: false, sent, blocked };
      }
      sent += 1;
    } catch {
      return { ok: false, needsConsent: false, sent, blocked: sent ? `Sent ${sent}, then Gmail could not be reached.` : "Could not reach Gmail." };
    }
  }
  return { ok: true, needsConsent: false, sent };
}

const GRADE_PENDING = "hlc-grade-notice-send";

export function saveConfirmedPairs(pairs: MailPair[]) {
  sessionStorage.setItem(PENDING, JSON.stringify({ pairs, at: Date.now() }));
}

export function saveGradeNoticeSend(classId: string) {
  sessionStorage.setItem(GRADE_PENDING, JSON.stringify({ classId, at: Date.now() }));
}

export function readGradeNoticeSend(): string | null {
  const raw = sessionStorage.getItem(GRADE_PENDING);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { classId?: string; at?: number };
    if (!parsed.at || Date.now() - parsed.at > TEN_MINUTES || !parsed.classId) {
      sessionStorage.removeItem(GRADE_PENDING);
      return null;
    }
    return parsed.classId;
  } catch {
    sessionStorage.removeItem(GRADE_PENDING);
    return null;
  }
}

export function clearGradeNoticeSend() {
  sessionStorage.removeItem(GRADE_PENDING);
}

export function readConfirmedPairs(): MailPair[] | null {
  const raw = sessionStorage.getItem(PENDING);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { pairs?: MailPair[]; at?: number };
    if (!parsed.at || Date.now() - parsed.at > TEN_MINUTES || !Array.isArray(parsed.pairs) || parsed.pairs.length === 0) {
      sessionStorage.removeItem(PENDING);
      return null;
    }
    const pairs = parsed.pairs.filter((pair) => pair.assessmentId && pair.studentId);
    return pairs.length ? pairs : null;
  } catch {
    sessionStorage.removeItem(PENDING);
    return null;
  }
}

export function clearConfirmedPairs() {
  sessionStorage.removeItem(PENDING);
}

function redirectMessage(params: URLSearchParams): string | null {
  const raw = params.get("error_description") || params.get("error");
  if (!raw) return null;
  const text = raw.replace(/\+/g, " ").trim();
  if (!text || /ya29\.|access_token|client_secret/i.test(text)) return "Google did not allow sending mail.";
  return text.slice(0, 300);
}

export function googleRedirectError(search: string, hash = ""): string | null {
  const query = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const fragment = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  return redirectMessage(query) ?? redirectMessage(fragment);
}

export function safeMailError(error: unknown) {
  const text = error instanceof Error ? error.message : "Could not send";
  if (/ya29\.|googleAccessToken|access_token|client_secret/i.test(text)) return "Could not send.";
  return text;
}
