import { describe, expect, it } from "vitest";
import { GMAIL_SEND_SCOPE, HLC_GOOGLE_CLIENT_ID, clearConfirmedPairs, deliverRequizMail, encodeGmailRaw, gmailGrant, gmailRaw, googleRedirectError, readConfirmedPairs, saveConfirmedPairs, studentSignInOptions, teacherMailConsent, type OutboundMail } from "@/lib/google-auth";

const token = "ya29.teacher-mail-token-example";
const grant = {
  email: "chyeung@hlc.edu.hk",
  email_verified: "true",
  scope: `openid email profile ${GMAIL_SEND_SCOPE}`,
  aud: HLC_GOOGLE_CLIENT_ID,
  azp: HLC_GOOGLE_CLIENT_ID,
};

function message(to: string, titles = ["SQ2a"], name = "Horton"): OutboundMail {
  return {
    to,
    name,
    titles,
    keys: titles.map((title, index) => `${to}:${title}:${index}`),
    from: "chyeung@hlc.edu.hk",
    subject: "Re-quiz today after school",
    text: "",
  };
}

function decodeRaw(raw: string) {
  const pad = raw.replaceAll("-", "+").replaceAll("_", "/");
  return atob(pad + "=".repeat((4 - (pad.length % 4)) % 4));
}

function mockFetch(routes: (url: string) => { status: number; body: unknown }) {
  const calls: { url: string; body: string }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const href = String(url);
    calls.push({ url: href, body: String(init?.body ?? "") });
    const result = routes(href);
    return new Response(JSON.stringify(result.body), { status: result.status });
  }) as typeof fetch;
  return { fetcher, calls };
}

describe("teacher re-quiz mail", () => {
  it("keeps gmail.send off the student sign-in request", () => {
    expect(studentSignInOptions("https://hlc-grading.vercel.app")).toEqual({
      provider: "google",
      options: {
        redirectTo: "https://hlc-grading.vercel.app",
        queryParams: { hd: "hlc.edu.hk" },
      },
    });
    expect(teacherMailConsent("https://hlc-grading.vercel.app")).toEqual({
      provider: "google",
      options: {
        redirectTo: "https://hlc-grading.vercel.app/requiz",
        scopes: GMAIL_SEND_SCOPE,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
          include_granted_scopes: "true",
          hd: "hlc.edu.hk",
          login_hint: "chyeung@hlc.edu.hk",
        },
      },
    });
  });

  it("accepts only the teacher grant for this Google client", () => {
    expect(gmailGrant(grant)).toEqual({ ok: true });
    expect(gmailGrant({ ...grant, email: "hlc230009@hlc.edu.hk" }).ok).toBe(false);
    expect(gmailGrant({ ...grant, scope: "openid email profile" }).ok).toBe(false);
    expect(gmailGrant({ ...grant, aud: "another-client.apps.googleusercontent.com", azp: "another-client.apps.googleusercontent.com" }).ok).toBe(false);
  });

  it("builds one plain message to the selected student", () => {
    const raw = gmailRaw({
      from: "chyeung@hlc.edu.hk",
      to: "HLC220046@hlc.edu.hk",
      subject: "Re-quiz: SQ2a\r\nBcc: other@hlc.edu.hk",
      text: "Please come find your teacher for a re-quiz on SQ2a.",
    });
    expect(raw.split(/\r?\n/).filter((line) => line.startsWith("To:"))).toEqual(["To: HLC220046@hlc.edu.hk"]);
    expect(raw).not.toContain("\nBcc:");
    expect(raw).toContain("Subject: Re-quiz: SQ2a Bcc: other@hlc.edu.hk");
    expect(decodeRaw(encodeGmailRaw(raw))).toBe(raw);
  });

  it("sends only the prepared students after the teacher grant is checked", async () => {
    const { fetcher, calls } = mockFetch((url) => url.includes("tokeninfo")
      ? { status: 200, body: grant }
      : { status: 200, body: { id: "msg" } });
    const result = await deliverRequizMail([
      message("HLC220046@hlc.edu.hk", ["SQ2a"], "Horton"),
      message("HLC230009@hlc.edu.hk", ["SQ3b"], "Nadia"),
    ], token, fetcher);
    expect(result).toEqual({ ok: true, needsConsent: false, sent: 2 });
    const sent = calls.filter((call) => call.url.includes("messages/send"));
    expect(calls.map((call) => call.url)).toEqual([
      "https://oauth2.googleapis.com/tokeninfo",
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    ]);
    const bodies = sent.map((call) => decodeRaw(JSON.parse(call.body).raw as string));
    const first = bodies[0] ?? "";
    const second = bodies[1] ?? "";
    expect(first).toContain("To: HLC220046@hlc.edu.hk");
    expect(first).toContain("Subject: Re-quiz today after school");
    expect(first.split("\r\n\r\n").slice(1).join("\r\n\r\n")).toBe("Dear Horton,\r\n\r\nPlease come find me after school for a re-quiz on SQ2a.\r\n\r\nhttps://hlc-grading.vercel.app\r\n\r\nBest regards,\r\nMr. Yeung");
    expect(second.split("\r\n\r\n").slice(1).join("\r\n\r\n").startsWith("Dear Nadia,")).toBe(true);
    expect(second).toContain("To: HLC230009@hlc.edu.hk");
    expect(bodies.join("\n")).not.toContain("HLC999999");
  });

  it("puts every selected paper for one student into one email", async () => {
    const { fetcher, calls } = mockFetch((url) => url.includes("tokeninfo")
      ? { status: 200, body: grant }
      : { status: 200, body: { id: "msg" } });
    const result = await deliverRequizMail([message("HLC220046@hlc.edu.hk", ["Chapter 1 CQ", "Chapter 2 CQ"])], token, fetcher);
    expect(result).toEqual({ ok: true, needsConsent: false, sent: 1 });
    const raw = decodeRaw(JSON.parse(calls[1]!.body).raw as string);
    expect(raw).toContain("Subject: Re-quiz today after school");
    expect(raw).toContain("Please come find me after school for a re-quiz on Chapter 1 CQ and Chapter 2 CQ.");
    expect(raw).toContain("https://hlc-grading.vercel.app");
    expect(calls.filter((call) => call.url.includes("messages/send"))).toHaveLength(1);
  });

  it("does not call Gmail when the grant, paper, or address is refused", async () => {
    const refused = mockFetch(() => { throw new Error("network should not be used"); });
    expect(await deliverRequizMail([message("HLC220046@hlc.edu.hk", ["JFQ 1"])], token, refused.fetcher)).toMatchObject({ ok: false, sent: 0 });
    expect(await deliverRequizMail([message("other@gmail.com")], token, refused.fetcher)).toMatchObject({ ok: false, sent: 0 });

    const missing = mockFetch(() => ({ status: 200, body: { ...grant, scope: "openid email" } }));
    const result = await deliverRequizMail([message("HLC220046@hlc.edu.hk")], token, missing.fetcher);
    expect(result).toMatchObject({ ok: false, needsConsent: true, sent: 0 });
    expect(missing.calls.map((call) => call.url)).toEqual(["https://oauth2.googleapis.com/tokeninfo"]);
  });

  it("stops after a Gmail refusal and reports how many left", async () => {
    let n = 0;
    const { fetcher, calls } = mockFetch((url) => {
      if (url.includes("tokeninfo")) return { status: 200, body: grant };
      n += 1;
      const disabled = "Gmail API has not been used in project 193381615172 before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=193381615172 then retry. If you enabled this API recently, wait a few minutes for the action to propagate to our systems and retry.";
      return n === 1 ? { status: 200, body: { id: "msg" } } : { status: 403, body: { error: { message: disabled, status: "PERMISSION_DENIED" } } };
    });
    const result = await deliverRequizMail([
      message("HLC220046@hlc.edu.hk"),
      message("HLC230009@hlc.edu.hk"),
    ], token, fetcher);
    expect(result).toEqual({
      ok: false,
      needsConsent: false,
      sent: 1,
      blocked: "Gmail is turned off for this app, so the letter was not sent.",
    });
    expect(calls.filter((call) => call.url.includes("messages/send"))).toHaveLength(2);
  });

  it("can address the practice student without asking that account to send mail", async () => {
    const { fetcher, calls } = mockFetch((url) => url.includes("tokeninfo")
      ? { status: 200, body: grant }
      : { status: 200, body: { id: "msg" } });
    const result = await deliverRequizMail([message("math@hlc.edu.hk", ["SQ1a"])], token, fetcher);
    expect(result).toEqual({ ok: true, needsConsent: false, sent: 1 });
    const sent = calls.find((call) => call.url.includes("messages/send"));
    expect(JSON.stringify(studentSignInOptions("https://hlc-grading.vercel.app"))).not.toContain("gmail.send");
    const refused = await deliverRequizMail([message("office@hlc.edu.hk")], token, fetcher);
    expect(refused).toMatchObject({ ok: false, sent: 0, blocked: "Only selected student addresses can be emailed." });
  });

  it("remembers the confirmed rows until Google returns", () => {
    clearConfirmedPairs();
    expect(readConfirmedPairs()).toBeNull();
    saveConfirmedPairs([{ assessmentId: "a", studentId: "s" }]);
    expect(readConfirmedPairs()).toEqual([{ assessmentId: "a", studentId: "s" }]);
    clearConfirmedPairs();
    expect(googleRedirectError("?error=access_denied")).toBe("access_denied");
    expect(googleRedirectError("", "#error_description=Google+did+not+allow+sending+mail")).toBe("Google did not allow sending mail");
    expect(googleRedirectError("?error_description=ya29.secret-token")).toBe("Google did not allow sending mail.");
  });
});
