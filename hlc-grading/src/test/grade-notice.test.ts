import { describe, expect, it } from "vitest";
import { classMailRecipientAllowed, createdGradeNotices, gradeNoticeMessage, savedGradeNotices } from "@/lib/grade-notice";
import { deliverGradeMail, studentSignInOptions, teacherGradeMailConsent, teacherMailConsent, GMAIL_SEND_SCOPE, HLC_GOOGLE_CLIENT_ID } from "@/lib/google-auth";
import { GRADING_SITE_URL } from "@/lib/site-link";

const students = [
  { id: "s1", name: "CHAN Tai Man", student_number: "HLC230009" },
  { id: "s2", name: "LEE Siu Ming", student_number: "HLC230010" },
  { id: "m", name: "Math Test", student_number: "math", practice: true },
];
const trialClass = { name: "TRIAL", term: "T1" };
const s4aClass = { name: "S4A", term: "T1" };
const trialStudents = [
  { id: "trial", name: "Trial Account", student_number: "math", practice: false },
];

const token = "ya29.teacher-mail-token-example";
const grant = {
  email: "chyeung@hlc.edu.hk",
  email_verified: "true",
  scope: `openid email profile ${GMAIL_SEND_SCOPE}`,
  aud: HLC_GOOGLE_CLIENT_ID,
  azp: HLC_GOOGLE_CLIENT_ID,
};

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

describe("class grade notices", () => {
  it("writes Canvas-style created, graded, and changed letters", () => {
    expect(gradeNoticeMessage("created", "CHAN Tai Man", "Chapter 1 CQ")).toEqual({
      subject: "Assignment created: Chapter 1 CQ",
      text: `Dear CHAN Tai Man,\n\nChapter 1 CQ has been created. You can open the grading portal to see it.\n\n${GRADING_SITE_URL}\n\nBest regards,\nMr. Yeung`,
    });
    expect(gradeNoticeMessage("graded", "CHAN Tai Man", "Chapter 1 CQ", "18")).toEqual({
      subject: "Assignment graded: Chapter 1 CQ",
      text: `Dear CHAN Tai Man,\n\nChapter 1 CQ has been graded. Your mark is 18.\n\n${GRADING_SITE_URL}\n\nBest regards,\nMr. Yeung`,
    });
    expect(gradeNoticeMessage("changed", "CHAN Tai Man", "Chapter 1 CQ", "16")).toEqual({
      subject: "Score changed: Chapter 1 CQ",
      text: `Dear CHAN Tai Man,\n\nYour score for Chapter 1 CQ has been changed. Your mark is now 16.\n\n${GRADING_SITE_URL}\n\nBest regards,\nMr. Yeung`,
    });
  });

  it("emails every class student when a paper is created, and leaves S4A math out", () => {
    const notices = createdGradeNotices({ kind: "CQ", title: "Chapter 1 CQ" }, students, s4aClass);
    expect(notices.map((notice) => notice.to)).toEqual(["HLC230009@hlc.edu.hk", "HLC230010@hlc.edu.hk"]);
    expect(notices.every((notice) => notice.subject === "Assignment created: Chapter 1 CQ")).toBe(true);
    expect(createdGradeNotices({ kind: "DAILY", title: "Daily performance" }, students, s4aClass)).toEqual([]);
    expect(createdGradeNotices({ kind: "CQ", title: "Chapter 1 CQ" }, [
      { id: "p", name: "Practice Row", student_number: "HLC230099", practice: true },
    ], s4aClass)).toEqual([]);
    expect(classMailRecipientAllowed("math@hlc.edu.hk", s4aClass)).toBe(false);
    expect(classMailRecipientAllowed("HLC230009@hlc.edu.hk", s4aClass)).toBe(true);
  });

  it("treats Trial T1 math as a normal student for created, graded, and changed letters", () => {
    const created = createdGradeNotices({ kind: "CQ", title: "Chapter 1 CQ" }, trialStudents, trialClass);
    expect(created).toMatchObject([{
      to: "math@hlc.edu.hk",
      subject: "Assignment created: Chapter 1 CQ",
      text: `Dear Trial Account,\n\nChapter 1 CQ has been created. You can open the grading portal to see it.\n\n${GRADING_SITE_URL}\n\nBest regards,\nMr. Yeung`,
    }]);
    expect(createdGradeNotices({ kind: "DAILY", title: "Daily performance" }, trialStudents, trialClass)).toEqual([]);
    const graded = savedGradeNotices(
      { kind: "SQ", title: "SQ 1" },
      trialStudents,
      [],
      [{ student_id: "trial", grade: null, score: 18, absent: false }],
      trialClass,
    );
    expect(graded).toMatchObject([{ to: "math@hlc.edu.hk", kind: "graded", subject: "Assignment graded: SQ 1" }]);
    expect(graded[0]?.text).toContain("Your mark is 18.");
    const changed = savedGradeNotices(
      { kind: "SQ", title: "SQ 1" },
      trialStudents,
      [{ student_id: "trial", grade: null, score: 18, absent: false }],
      [{ student_id: "trial", grade: null, score: 16, absent: false }],
      trialClass,
    );
    expect(changed).toMatchObject([{ to: "math@hlc.edu.hk", kind: "changed", subject: "Score changed: SQ 1" }]);
    expect(changed[0]?.text).toContain("Your mark is now 16.");
    expect(classMailRecipientAllowed("math@hlc.edu.hk", trialClass)).toBe(true);
  });

  it("emails graded marks first, then only the student whose score changed", () => {
    const first = savedGradeNotices(
      { kind: "SQ", title: "SQ 1" },
      students,
      [],
      [
        { student_id: "s1", grade: null, score: 18, absent: false },
        { student_id: "s2", grade: null, score: 12, absent: false },
        { student_id: "m", grade: null, score: 20, absent: false },
      ],
      s4aClass,
    );
    expect(first.map((notice) => [notice.to, notice.kind, notice.subject])).toEqual([
      ["HLC230009@hlc.edu.hk", "graded", "Assignment graded: SQ 1"],
      ["HLC230010@hlc.edu.hk", "graded", "Assignment graded: SQ 1"],
    ]);
    const later = savedGradeNotices(
      { kind: "SQ", title: "SQ 1" },
      students,
      [
        { student_id: "s1", grade: null, score: 18, absent: false },
        { student_id: "s2", grade: null, score: 12, absent: false },
        { student_id: "m", grade: null, score: 20, absent: false },
      ],
      [
        { student_id: "s1", grade: null, score: 16, absent: false },
        { student_id: "s2", grade: null, score: 12, absent: false },
        { student_id: "m", grade: null, score: 18, absent: false },
      ],
      s4aClass,
    );
    expect(later).toHaveLength(1);
    expect(later[0]).toMatchObject({ to: "HLC230009@hlc.edu.hk", kind: "changed", subject: "Score changed: SQ 1" });
    expect(later[0]?.text).toContain("Your mark is now 16.");
    expect(savedGradeNotices(
      { kind: "DAILY", title: "Daily performance" },
      students,
      [],
      [{ student_id: "m", grade: null, score: 8, absent: false }],
      s4aClass,
    )).toEqual([]);
  });

  it("keeps student sign-in free of gmail.send and leaves the re-quiz consent path unchanged", () => {
    expect(JSON.stringify(studentSignInOptions("https://hlc-grading.vercel.app"))).not.toContain("gmail.send");
    expect(teacherMailConsent("https://hlc-grading.vercel.app").options.redirectTo).toBe("https://hlc-grading.vercel.app/requiz");
    expect(teacherGradeMailConsent("https://hlc-grading.vercel.app").options.redirectTo).toBe("https://hlc-grading.vercel.app/entry");
    expect(teacherGradeMailConsent("https://hlc-grading.vercel.app").options.scopes).toBe(GMAIL_SEND_SCOPE);
  });

  it("can address the math tester for a class letter, and stops when Gmail is off", async () => {
    const { fetcher: mathFetch, calls: mathCalls } = mockFetch((url) => url.includes("tokeninfo")
      ? { status: 200, body: grant }
      : { status: 200, body: { id: "msg" } });
    expect(await deliverGradeMail([{
      to: "math@hlc.edu.hk",
      from: "chyeung@hlc.edu.hk",
      subject: "Assignment created: Chapter 1 CQ",
      text: "Dear Math Test,\n\nChapter 1 CQ has been created.",
    }], token, mathFetch)).toEqual({ ok: true, needsConsent: false, sent: 1 });
    expect(mathCalls.some((call) => call.url.includes("messages/send"))).toBe(true);
    expect(decodeRaw(JSON.parse(mathCalls[1]!.body).raw as string)).toContain(GRADING_SITE_URL);

    const { fetcher, calls } = mockFetch((url) => {
      if (url.includes("tokeninfo")) return { status: 200, body: grant };
      const disabled = "Gmail API has not been used in project 193381615172 before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=193381615172 then retry.";
      return { status: 403, body: { error: { message: disabled, status: "PERMISSION_DENIED" } } };
    });
    const created = createdGradeNotices({ kind: "HW", title: "Homework 1" }, students, s4aClass)[0]!;
    const result = await deliverGradeMail([{ to: created.to, from: created.from, subject: created.subject, text: created.text }], token, fetcher);
    expect(result).toEqual({
      ok: false,
      needsConsent: false,
      sent: 0,
      blocked: "Gmail is turned off for this app, so the letter was not sent.",
    });
    const raw = decodeRaw(JSON.parse(calls[1]!.body).raw as string);
    expect(raw).toContain("Subject: Assignment created: Homework 1");
    expect(raw).toContain("Homework 1 has been created.");
    expect(raw).toContain(GRADING_SITE_URL);
    expect(raw).toContain("Best regards,\r\nMr. Yeung");
    expect(raw).not.toContain("Re-quiz today after school");
  });
});
