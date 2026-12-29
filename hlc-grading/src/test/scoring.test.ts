import { describe, expect, it } from "vitest";
import { computeA2, computeA3, computeOverall, computeWebsams, compareClassRoster, componentPart, continuousStanding, satWeight, top3, a3StillNeeded, a3StillNeededLine, chartLabel, classRangeBar, displayMark, examPercentLabel, passCheerLines, rankingPartText, visitPassLine, formLevel, identityFromEmail, isRequizPaper, parseRoster, portalRole, requizItems, requizOutbound, requizSelectionCovered, rosterRowMatchesSession, showsPaper2, studentCanSeePaper, studentMarkPercent, GRADE_VALUE, GRADES, homeworkACount, homeworkLetter, homeworkMeanLetter, quizAbsence, requizAddress, requizMessage, assessmentStats, buildScoreMap, honorsWeight, leaderboard, overallLeaderboard, recentImprovement, recentQuizChange, teacherOverallOrder, topOverallPlaces, SCORE_SHEET_WARNING, scoreSheetWarning, type Assessment, type Score, type Student } from "@/lib/scoring";

describe("scoring rules", () => {
  it("scores a blank mock and daily as 0, so A2 is earned times 2", () => {
    expect(computeA2({ HW: 100, SQ: null, CQ: null, MOCK: null, DAILY: null })).toBe(60);
    expect(computeA2({ HW: 100, SQ: null, CQ: 50, MOCK: null, DAILY: null })).toBe(90);
    expect(computeA2(
      { HW: null, SQ: null, CQ: 100, MOCK: null, DAILY: null },
      { HW: 0, SQ: 0, CQ: 20, MOCK: 0, DAILY: 0 },
    )).toBe(40);
  });
  it("A3 uses 65/35 when paper 2 is filled, paper 1 alone otherwise", () => {
    expect(computeA3(80, 60)).toBeCloseTo((0.65 * 80 + 0.35 * 60) * 2);
    expect(computeA3(80, null)).toBe(160);
  });
  it("says what A3 is still needed for an overall of 100, or that the mark has passed", () => {
    expect(a3StillNeeded(100, 100, null)).toEqual({ passed: false, needed: 100 });
    expect(a3StillNeeded(200, 200, null)).toEqual({ passed: true });
    expect(a3StillNeeded(100, 100, 100)).toEqual({ passed: true });
    expect(a3StillNeeded(null, null, null)).toEqual({ passed: false, needed: 250 });
    const needed = a3StillNeeded(160, 120, null);
    expect(needed).toEqual({ passed: false, needed: 50 });
    expect(a3StillNeededLine(needed.passed ? 0 : needed.needed)).toBe("You just need to get 50% for your exam to pass!");
    expect(a3StillNeededLine(120)).toBe("You just need to get 60% for your exam to pass!");
    expect(a3StillNeededLine(101)).toBe("You just need to get 50.5% for your exam to pass!");
    expect(examPercentLabel(99)).toBe("50%");
    expect(examPercentLabel(250)).toBe("125%");
    expect(rankingPartText(null, "pending")).toBe("Not yet available");
    expect(rankingPartText(0, "pending")).toBe("0.0");
    expect(rankingPartText(160, "pending")).toBe("160.0");
    expect(passCheerLines("Ada", false)).toEqual([
      "Ada, add oil ah! 💪",
      "Ada, ga yau ah! 🔥",
      "Ada, cha siu siu ja! ✨",
      "Ada, 5 hou fong hei ah! 🙌",
    ]);
    expect(passCheerLines("Ada", true)).toEqual([
      "Ada, hou lek lek ah nei! 🎉",
      "Ada, ho sai lei ah! ⭐",
      "Ada, dim gai nei gum ging geh?! 😎",
    ]);
    expect([...passCheerLines("Ada", false), ...passCheerLines("Ada", true), a3StillNeededLine(50)].join(" ")).not.toMatch(/[\u3400-\u9fff]/);
    const store = new Map<string, string>();
    const memory = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } };
    expect(visitPassLine("Ada", false, memory, 0.99)).toBe("Ada, 5 hou fong hei ah! 🙌");
    expect(visitPassLine("Ada", false, memory, 0)).toBe("Ada, 5 hou fong hei ah! 🙌");
    expect(visitPassLine("Ada", true, memory, 0)).toBe("Ada, hou lek lek ah nei! 🎉");
  });
  it("keeps only the top 10 places on the overall ranking", () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({ rank: index + 1, name: `S${index}` }));
    expect(topOverallPlaces(rows).map((row) => row.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(topOverallPlaces([{ rank: 10, name: "A" }, { rank: 10, name: "B" }, { rank: 11, name: "C" }])).toHaveLength(2);
  });
  it("overall is 0.2 A1 + 0.4 A2 + 0.4 A3", () => {
    expect(computeOverall(100, 150, 200)).toBeCloseTo(20 + 60 + 80);
  });
  it("homework map", () => {
    expect(GRADE_VALUE["A-"]).toBe(90);
    expect(GRADE_VALUE["C+"]).toBe(50);
    expect(GRADE_VALUE.F).toBe(0);
  });
  it("refuses a missing score or a score above the total", () => {
    expect(scoreSheetWarning("CQ", 100, [{ score: null, absent: false }])).toBe(SCORE_SHEET_WARNING);
    expect(scoreSheetWarning("CQ", 100, [{ score: 101, absent: false }])).toBe(SCORE_SHEET_WARNING);
    expect(SCORE_SHEET_WARNING).toBe("A score is missing, or a score is above the total.");
    expect(scoreSheetWarning("CQ", 100, [{ score: 100, absent: false }])).toBeNull();
    expect(scoreSheetWarning("CQ", 100, [{ score: null, absent: true }])).toBeNull();
    expect(scoreSheetWarning("HW", null, [{ score: null, absent: false }])).toBeNull();
  });
  it("top 3 uses competition ranking with ties at the cutoff, and needs 50%", () => {
    const r = top3([
      { studentId: "a", pct: 90 }, { studentId: "b", pct: 90 }, { studentId: "c", pct: 80 },
      { studentId: "d", pct: 80 }, { studentId: "e", pct: 70 },
    ]);
    expect(r.map((p) => [p.studentId, p.rank])).toEqual([["a", 1], ["b", 1], ["c", 3], ["d", 3]]);
    expect(top3([{ studentId: "x", pct: 40 }])).toEqual([]);
  });
  it("keeps the sat average and reduces that part's weight by the share sat", () => {
    const as: Assessment[] = [1, 2, 3, 4].map((i) => ({ id: `c${i}`, kind: "CQ" as const, title: "", total: i === 2 ? 80 : 100, position: i }));
    const row = (assessment_id: string, score: number | null, absent: boolean): Score => ({ assessment_id, student_id: "s", grade: null, score, absent, requiz_done: false });
    const map = buildScoreMap([row("c1", 78, false), row("c2", 68, false), row("c3", null, true)]);
    const part = componentPart(as, "s", map);
    expect(part.pct).toBeCloseTo((78 + 85) / 2);
    expect(part).toMatchObject({ sat: 2, absent: 1 });
    expect(satWeight(30, part.sat, part.absent)).toBe(20);
    expect(satWeight(30, 4, 0)).toBe(30);
  });
  it("a homework absence reduces the weight and a missing grade does not", () => {
    const as: Assessment[] = [1, 2, 3].map((i) => ({ id: `h${i}`, kind: "HW" as const, title: "", total: null, position: i }));
    const map = buildScoreMap([
      { assessment_id: "h1", student_id: "s", grade: "A", score: null, absent: false, requiz_done: false },
      { assessment_id: "h2", student_id: "s", grade: null, score: null, absent: true, requiz_done: false },
      { assessment_id: "h3", student_id: "s", grade: null, score: null, absent: false, requiz_done: false },
    ]);
    const part = componentPart(as, "s", map);
    expect(part.pct).toBe(100);
    expect(part).toMatchObject({ sat: 1, absent: 1 });
    expect(satWeight(30, part.sat, part.absent)).toBe(15);
  });
  it("labels continuous assessment absent only under half the marks sat", () => {
    const papers: Assessment[] = [
      { id: "cq1", kind: "CQ", title: "", total: 100, position: 1 },
      { id: "cq2", kind: "CQ", title: "", total: 100, position: 2 },
      { id: "cq3", kind: "CQ", title: "", total: 100, position: 3 },
      { id: "blank", kind: "SQ", title: "", total: 100, position: 4 },
    ];
    const row = (assessment_id: string, score: number | null, absent: boolean): Score => ({ assessment_id, student_id: "s", grade: null, score, absent, requiz_done: false });
    const satTwo = buildScoreMap([row("cq1", 78, false), row("cq2", 85, false), row("cq3", null, true)]);
    const half = continuousStanding("s", papers, satTwo);
    expect(half.sat).toBe(20);
    expect(half.counted).toBe(30);
    expect(half.underHalf).toBe(false);
    const satOne = buildScoreMap([row("cq1", 78, false), row("cq2", null, true), row("cq3", null, true)]);
    const below = continuousStanding("s", papers, satOne);
    expect(below.sat).toBe(10);
    expect(below.counted).toBe(30);
    expect(below.underHalf).toBe(true);
    expect(below.absencePct).toBeCloseTo((20 / 30) * 100);
  });
  it("CHAN's chapter quizzes use weight 20 and the report card follows", () => {
    const papers: Assessment[] = [
      ["h1", "HW", null], ["h2", "HW", null], ["h3", "HW", null], ["h4", "HW", null],
      ["sq1", "SQ", 100], ["sq2", "SQ", 50], ["sq3", "SQ", 40], ["sq4", "SQ", 30], ["sq5", "SQ", 100],
      ["cq1", "CQ", 100], ["cq2", "CQ", 80], ["cq3", "CQ", 60],
      ["mock", "MOCK", 100], ["term", "TERM", 100], ["f1", "FINAL1", 100], ["f2", "FINAL2", 100],
    ].map(([id, kind, total], position) => ({ id: id as string, kind: kind as Assessment["kind"], title: id as string, total: total as number | null, position }));
    const score = (assessment_id: string, score: number | null, absent = false, grade: string | null = null): Score => ({ assessment_id, student_id: "s", grade, score, absent, requiz_done: false });
    const map = buildScoreMap([
      score("h1", null, false, "A-"), score("h2", null, false, "A"), score("h3", null, false, "B+"), score("h4", null, false, "A"),
      score("sq1", 90), score("sq2", 46), score("sq3", 22), score("sq4", 27), score("sq5", 76),
      score("cq1", 78), score("cq2", 68), score("cq3", null, true),
      score("mock", 88), score("term", 82),
    ]);
    const mark = computeWebsams("s", papers, map);
    expect(mark.components.CQ).toBeCloseTo(81.5);
    expect(mark.a1).toBe(164);
    expect(mark.a3).toBeNull();
    expect(mark.a2).toBeCloseTo((27.75 + 16.12 + 16.3 + 8.8) * 2);
    expect(mark.overall).toBeCloseTo(164 * 0.2 + (mark.a2 ?? 0) * 0.4);
  });
  it("keeps Nadia's A2 exact and rounds only the displayed mark", () => {
    const papers: Assessment[] = [
      ["hw1", "HW", null], ["hw2", "HW", null], ["hw3", "HW", null], ["hw4", "HW", null],
      ["sq1", "SQ", 14], ["jfq1", "SQ", 14], ["sq1b", "SQ", 19], ["jfq2", "SQ", 28], ["jfq3", "SQ", 12],
      ["sq2a", "SQ", 31], ["jfq4", "SQ", 20], ["sq3a", "SQ", 48], ["sq3b", "SQ", 56], ["jfq5a", "SQ", 16],
      ["jfq5b", "SQ", 18], ["sq4a", "SQ", 19], ["sq5a", "SQ", 13],
      ["cq1", "CQ", 28], ["cq2", "CQ", 35], ["cq3", "CQ", 26], ["cq4", "CQ", 34], ["cq5", "CQ", 43],
      ["daily", "DAILY", null], ["term", "TERM", 70], ["mock", "MOCK", null],
    ].map(([id, kind, total], position) => ({ id: id as string, kind: kind as Assessment["kind"], title: id as string, total: total as number | null, position }));
    const grade = (assessment_id: string, letter: string): Score => ({ assessment_id, student_id: "nadia", grade: letter, score: null, absent: false, requiz_done: false });
    const score = (assessment_id: string, value: number | null, absent = false): Score => ({ assessment_id, student_id: "nadia", grade: null, score: value, absent, requiz_done: false });
    const map = buildScoreMap([
      grade("hw1", "C-"), grade("hw2", "C"), grade("hw3", "C-"), grade("hw4", "A-"),
      score("sq1", 8), score("jfq1", 6), score("sq1b", 8), score("jfq2", 6), score("jfq3", 6),
      score("sq2a", 18), score("jfq4", 20), score("sq3a", null, true), score("sq3b", 22.5),
      score("jfq5a", 4), score("jfq5b", 6), score("sq4a", 8), score("sq5a", 1),
      score("cq1", 5), score("cq2", 8), score("cq3", 9), score("cq4", 9), score("cq5", 17),
      score("term", 31),
    ]);
    const mark = computeWebsams("nadia", papers, map);
    expect(mark.a2).not.toBe(78.3);
    expect(mark.components.SQ).not.toBe(43.3);
    expect(displayMark(mark.a2 ?? 0)).toBe("61.5");
    expect(displayMark(mark.a1 ?? 0)).toBe("88.6");
    expect(displayMark(mark.overall ?? 0)).toBe("42.3");
  });
  it("quiz absence counts an absence and ignores a blank score", () => {
    const as: Assessment[] = [
      { id: "sq1", kind: "SQ", title: "", total: 100, position: 1 },
      { id: "sq2", kind: "SQ", title: "", total: 100, position: 2 },
      { id: "cq", kind: "CQ", title: "", total: 100, position: 3 },
      { id: "hw", kind: "HW", title: "", total: null, position: 4 },
      { id: "term", kind: "TERM", title: "", total: 100, position: 5 },
    ];
    const row = (assessment_id: string, score: number | null, absent: boolean) => ({ assessment_id, student_id: "s", grade: null, score, absent, requiz_done: false });
    const map = buildScoreMap([
      row("sq1", null, true),
      row("sq2", null, false),
      row("cq", 0, false),
      row("hw", null, true),
      row("term", null, true),
    ]);
    expect(quizAbsence(as, "s", map)).toEqual({ absent: 1, sat: 1, pct: 50 });
    expect(quizAbsence([], "s", map)).toEqual({ absent: 0, sat: 0, pct: null });
  });
  it("A and A- both count as homework A", () => {
    const as: Assessment[] = [1, 2, 3].map((i) => ({ id: `h${i}`, kind: "HW", title: "", total: null, position: i }));
    const map = buildScoreMap([
      { assessment_id: "h1", student_id: "s", grade: "A", score: null, absent: false, requiz_done: false },
      { assessment_id: "h2", student_id: "s", grade: "A-", score: null, absent: false, requiz_done: false },
      { assessment_id: "h3", student_id: "s", grade: "B+", score: null, absent: false, requiz_done: false },
    ]);
    expect(homeworkACount(as, "s", map)).toBe(2);
    expect(homeworkACount(as, "s", map, true)).toBe(0);
  });
  it("leaves JFQ and follow-up quizzes out of the re-quiz list", () => {
    const titles = ["SQ1a", "JFQ 1 Factorization I", "Post Term Test Follow Up Quiz", "Chapter 3 post exam follow up quiz", "SQ2a"];
    const as: Assessment[] = titles.map((title, i) => ({ id: `a${i}`, kind: "SQ", title, total: 10, position: i }));
    const students: Student[] = [{ id: "s", student_number: "HLC230009", class_label: "4A", class_number: 1, name: "Nadia" }];
    const map = buildScoreMap(as.map((a) => ({ assessment_id: a.id, student_id: "s", grade: null, score: 1, absent: false, requiz_done: false })));
    expect(isRequizPaper("jfq")).toBe(false);
    expect(requizItems(as, students, map).map((r) => r.title)).toEqual(["SQ1a", "SQ2a"]);
    const items = requizItems(as, students, map);
    const sent = requizOutbound([{ assessmentId: "a0", studentId: "s" }, { assessmentId: "a1", studentId: "s" }], items, students);
    expect(sent).toEqual([{
      to: "HLC230009@hlc.edu.hk",
      name: "Nadia",
      titles: ["SQ1a"],
      keys: ["a0:s"],
      from: "chyeung@hlc.edu.hk",
      subject: "Re-quiz today after school",
      text: "Dear Nadia,\n\nPlease come find me after school for a re-quiz on SQ1a.\n\nhttps://hlc-grading.vercel.app\n\nBest regards,\nMr. Yeung",
    }]);
    expect(requizSelectionCovered(sent, [{ assessmentId: "a0", studentId: "s" }, { assessmentId: "a1", studentId: "s" }])).toBe(false);
    const both = requizOutbound([{ assessmentId: "a0", studentId: "s" }, { assessmentId: "a4", studentId: "s" }], items, students);
    expect(both).toHaveLength(1);
    expect(both[0]?.titles).toEqual(["SQ1a", "SQ2a"]);
    expect(both[0]?.text).toBe("Dear Nadia,\n\nPlease come find me after school for a re-quiz on SQ1a and SQ2a.\n\nhttps://hlc-grading.vercel.app\n\nBest regards,\nMr. Yeung");
    expect(requizSelectionCovered(both, [{ assessmentId: "a0", studentId: "s" }, { assessmentId: "a4", studentId: "s" }])).toBe(true);
  });
  it("lists a class by label 3A to 3E, then by class number", () => {
    const rows = [
      { class_label: "3C", class_number: 1, name: "Cara" },
      { class_label: "3A", class_number: 8, name: "Ada" },
      { class_label: "3B", class_number: 2, name: "Bea" },
      { class_label: "3A", class_number: 4, name: "Ann" },
      { class_label: "4A", class_number: 1, name: "Dee" },
    ].sort(compareClassRoster);
    expect(rows.map((row) => `${row.class_label}${row.class_number}`)).toEqual(["3A4", "3A8", "3B2", "3C1", "4A1"]);
  });
  it("keeps daily performance off the student paper list and leaves the mock exam on it", () => {
    expect(studentCanSeePaper("DAILY")).toBe(false);
    expect(studentCanSeePaper("MOCK")).toBe(true);
    expect(studentCanSeePaper("HW")).toBe(true);
  });
  it("keeps Paper 2 off S1 and S2, and off a class that declined it", () => {
    expect(formLevel("S4A")).toBe(4);
    expect(formLevel("s1m1")).toBe(1);
    expect(showsPaper2("S1M1", true)).toBe(false);
    expect(showsPaper2("S2C", true)).toBe(false);
    expect(showsPaper2("S3A", true)).toBe(true);
    expect(showsPaper2("S4A", false)).toBe(false);
    expect(showsPaper2("S6B", true)).toBe(true);
    expect(computeA3(80, null)).toBe(160);
  });
  it("reads the class roster example", () => {
    expect(parseRoster("HLC123456 1A1 Chan Tai Man (Tom)")).toEqual({
      rows: [{ student_number: "HLC123456", class_label: "1A", class_number: 1, name: "Chan Tai Man (Tom)" }],
      errors: [],
    });
    expect(parseRoster("230101\t1M1\t1\tCHAN Tai Man").rows[0]).toMatchObject({ student_number: "230101", class_label: "1M1", class_number: 1 });
  });
  it("a re-quiz email uses the student number and names the quiz", () => {
    expect(requizAddress("230101")).toBe("230101@hlc.edu.hk");
    expect(requizAddress("HLC230009")).toBe("HLC230009@hlc.edu.hk");
    expect(requizAddress("chan")).toBeNull();
    expect(requizAddress("math")).toBe("math@hlc.edu.hk");
    expect(requizMessage("Math Test", ["Chapter 3 CQ"])).toEqual({
      subject: "Re-quiz today after school",
      text: "Dear Math Test,\n\nPlease come find me after school for a re-quiz on Chapter 3 CQ.\n\nhttps://hlc-grading.vercel.app\n\nBest regards,\nMr. Yeung",
    });
    expect(requizMessage("Math Test", ["Chapter 1 CQ", "Chapter 2 CQ"]).text.startsWith("Dear Math Test,\n\n")).toBe(true);
    expect(requizMessage("Math Test", ["Chapter 1 CQ", "Chapter 2 CQ", "SQ2a"]).text).toContain("Chapter 1 CQ, Chapter 2 CQ and SQ2a.");
    expect(requizMessage("Math Test", ["SQ1a"]).text.endsWith("Best regards,\nMr. Yeung")).toBe(true);
  });
  it("only a school-domain student number is a student", () => {
    expect(identityFromEmail("123456@hlc.edu.hk")).toEqual({ role: "student", studentNumber: "123456" });
    expect(identityFromEmail("HLC230009@hlc.edu.hk")).toEqual({ role: "student", studentNumber: "hlc230009" });
    expect(identityFromEmail("HLC230009@gmail.com")).toEqual({ role: "none", studentNumber: null });
    expect(identityFromEmail("chyeung@hlc.edu.hk")).toEqual({ role: "none", studentNumber: null });
    expect(identityFromEmail("office@hlc.edu.hk")).toEqual({ role: "none", studentNumber: null });
    expect(identityFromEmail("math@hlc.edu.hk")).toEqual({ role: "student", studentNumber: "math" });
  });
  it("teacher access needs the app role on a confirmed school address", () => {
    const teacher = { appRole: "teacher", emailVerified: true };
    expect(portalRole("CHYeung@hlc.edu.hk", teacher).role).toBe("teacher");
    expect(portalRole("chyeung@hlc.edu.hk", { appRole: "teacher", emailVerified: false }).role).toBe("none");
    expect(portalRole("chyeung@hlc.edu.hk", { appRole: "authenticated", emailVerified: true }).role).toBe("none");
    expect(portalRole("chyeung@hlc.edu.hk", { emailVerified: true, google: true }).role).toBe("teacher");
    expect(portalRole("someone@gmail.com", { emailVerified: true, google: true }).role).toBe("none");
    expect(portalRole("HLC230009@gmail.com", teacher)).toEqual({ role: "none", studentNumber: null });
    expect(portalRole("HLC230009@hlc.edu.hk", { emailVerified: true })).toEqual({ role: "student", studentNumber: "hlc230009" });
    expect(portalRole("math@hlc.edu.hk", { emailVerified: true })).toEqual({ role: "student", studentNumber: "math" });
    expect(portalRole("math@hlc.edu.hk", { emailVerified: true, google: true }).role).toBe("student");
    expect(portalRole("HLC230009@hlc.edu.hk", { emailVerified: false }).role).toBe("none");
  });
  it("a roster row opens only for its own school address", () => {
    expect(rosterRowMatchesSession("HLC230009", "hlc230009@hlc.edu.hk")).toBe(true);
    expect(rosterRowMatchesSession("HLC230009", "hlc230009@gmail.com")).toBe(false);
    expect(rosterRowMatchesSession("chan", "chan@hlc.edu.hk")).toBe(false);
    expect(rosterRowMatchesSession("math", "math@hlc.edu.hk")).toBe(true);
  });
  it("homework on the student screen is the entered letter", () => {
    for (const letter of GRADES) expect(homeworkLetter(letter, false)).toBe(letter);
    expect(homeworkLetter("A-", true)).toBe("ABS");
    expect(homeworkLetter(null, false)).toBe("not yet entered");
    expect(homeworkLetter("", false)).toBe("not yet entered");
  });
  it("turns a homework class mean into the nearest letter", () => {
    expect(homeworkMeanLetter(100)).toBe("A");
    expect(homeworkMeanLetter(90)).toBe("A-");
    expect(homeworkMeanLetter(72)).toBe("B");
    expect(homeworkMeanLetter(72.5)).toBe("B");
    expect(homeworkMeanLetter(75)).toBe("B+");
    expect(homeworkMeanLetter(0)).toBe("F");
    expect(homeworkMeanLetter(null)).toBeNull();
  });
  it("ranks the overall top three with a chapter quiz worth more than a section quiz", () => {
    expect(honorsWeight(1, 0)).toBeGreaterThan(honorsWeight(0, 1));
    const students: Student[] = ["a", "b", "c", "d"].map((id, index) => ({ id, student_number: id, class_label: "4A", class_number: index + 1, name: id }));
    const papers: Assessment[] = [
      { id: "cq", kind: "CQ", title: "Chapter", total: 100, position: 1 },
      { id: "sq", kind: "SQ", title: "Section", total: 100, position: 2 },
    ];
    const row = (assessment_id: string, student_id: string, score: number): Score => ({ assessment_id, student_id, grade: null, score, absent: false, requiz_done: false });
    const map = buildScoreMap([
      row("cq", "a", 90), row("cq", "b", 80), row("cq", "c", 70), row("cq", "d", 60),
      row("sq", "d", 95), row("sq", "c", 90), row("sq", "b", 40), row("sq", "a", 30),
    ]);
    const board = leaderboard(papers, students, map);
    expect(board.find((row) => row.studentId === "c")).toMatchObject({ cq: 1, sq: 1, rank: 1 });
    expect(board.find((row) => row.studentId === "a")).toMatchObject({ cq: 1, sq: 0, rank: 2 });
    expect(board.find((row) => row.studentId === "d")).toMatchObject({ cq: 0, sq: 1, rank: 4 });
    expect(board.find((row) => row.studentId === "a")!.rank).toBeLessThan(board.find((row) => row.studentId === "d")!.rank);
  });
  it("gives the change between the two latest quizzes of one kind", () => {
    const papers = [
      { title: "SQ1a", kind: "SQ" as const, pct: 40 as number | "ABS" | null },
      { title: "JFQ 1", kind: "SQ" as const, pct: 50 },
      { title: "SQ3b", kind: "SQ" as const, pct: 70 },
      { title: "Chapter 1 CQ", kind: "CQ" as const, pct: 80 },
      { title: "Chapter 2 CQ", kind: "CQ" as const, pct: 65 },
      { title: "blank", kind: "SQ" as const, pct: null },
    ];
    expect(recentQuizChange(papers, "SQ")).toEqual({ older: "JFQ 1", newer: "SQ3b", change: 20 });
    expect(recentQuizChange(papers, "CQ")).toEqual({ older: "Chapter 1 CQ", newer: "Chapter 2 CQ", change: -15 });
    expect(recentQuizChange([{ title: "SQ1a", kind: "SQ", pct: 40 }], "SQ")).toBeNull();
    expect(recentImprovement(papers, "SQ")).toBe("Recent SQ improvement: +20.0%");
    expect(recentImprovement(papers, "CQ")).toBe("Recent CQ improvement: Not available");
    expect(recentImprovement([{ title: "SQ1a", kind: "SQ", pct: 40 }], "SQ")).toBe("Recent SQ improvement: Not available");
    expect(recentImprovement([{ title: "SQ1a", kind: "SQ", pct: 40 }, { title: "SQ1b", kind: "SQ", pct: 40 }], "SQ")).toBe("Recent SQ improvement: Not available");
    expect(recentImprovement([{ title: "SQ1a", kind: "SQ", pct: 40 }, { title: "SQ1b", kind: "SQ", pct: 40.04 }], "SQ")).toBe("Recent SQ improvement: Not available");
    expect(recentImprovement([{ title: "SQ1a", kind: "SQ", pct: 40 }, { title: "SQ1b", kind: "SQ", pct: 40.14 }], "SQ")).toBe("Recent SQ improvement: +0.1%");
    expect(recentImprovement(papers, "SQ")).not.toContain("SQ3b");
  });
  it("shortens a chart label and leaves the date off", () => {
    expect(chartLabel("Chapter 4 CQ")).toBe("CQ4");
    expect(chartLabel("Chapter 2 SQ 1a")).toBe("SQ1a");
    expect(chartLabel("Chapter 4 SQ 2")).toBe("SQ2");
    expect(chartLabel("Chapter 3 SQ")).toBe("SQ3");
    expect(chartLabel("SQ1b")).toBe("SQ1b");
    expect(chartLabel("JFQ 3 Mensuration I")).toBe("JFQ 3");
    expect(chartLabel("Term test")).toBe("Term test");
  });
  it("ranks the dashboard by the report-card overall and leaves a practice student out", () => {
    const students: Student[] = [
      { id: "a", student_number: "a", class_label: "S4A", class_number: 1, name: "Ada" },
      { id: "b", student_number: "b", class_label: "S4A", class_number: 2, name: "Bo" },
      { id: "c", student_number: "c", class_label: "S4A", class_number: 3, name: "Cara" },
      { id: "d", student_number: "d", class_label: "3B", class_number: 4, name: "Dee" },
      { id: "m", student_number: "math", class_label: "S4A", class_number: 99, name: "Math Test", practice: true },
    ];
    const papers: Assessment[] = [{ id: "term", kind: "TERM", title: "Term test", total: 100, position: 1 }];
    const row = (student_id: string, score: number): Score => ({ assessment_id: "term", student_id, grade: null, score, absent: false, requiz_done: false });
    const map = buildScoreMap([row("a", 80), row("b", 50), row("c", 80), row("m", 100)]);
    const board = overallLeaderboard(students, papers, map);
    expect(board.map((item) => item.studentId)).toEqual(["a", "c", "b"]);
    expect(board.find((item) => item.studentId === "a")).toMatchObject({ rank: 1 });
    expect(board.find((item) => item.studentId === "c")).toMatchObject({ rank: 1 });
    expect(board.find((item) => item.studentId === "b")).toMatchObject({ rank: 3 });
    expect(topOverallPlaces(board)).toHaveLength(3);
    const teacher = teacherOverallOrder(students, [
      { studentId: "a", a1: 160, a2: 140, a3: null, overall: 160 },
      { studentId: "b", a1: null, a2: 80, a3: 100, overall: 100 },
      { studentId: "c", a1: 150, a2: 150, a3: 180, overall: 160 },
      { studentId: "m", a1: 200, a2: 200, a3: 200, overall: 200 },
      { studentId: "d", overall: null },
    ]);
    expect(teacher.map((row) => row.studentId)).toEqual(["b", "a", "c", "d"]);
    expect(teacher.map((row) => row.overall)).toEqual([100, 160, 160, null]);
    expect(teacher.find((row) => row.studentId === "a")).toMatchObject({ name: "Ada", classLabel: "S4A", classNumber: 1, a1: 160, a3: null });
    expect(teacher.find((row) => row.studentId === "b")?.a1).toBeNull();
    expect(teacher.some((row) => row.studentId === "m")).toBe(false);
  });
  it("counts a JFQ paper stored as a section quiz, and does not read the title", () => {
    const students: Student[] = ["a", "b", "c", "d"].map((id, index) => ({ id, student_number: id, class_label: "4A", class_number: index + 1, name: id }));
    const papers: Assessment[] = [
      { id: "jfq", kind: "SQ", title: "JFQ 1 Factorization I", total: 100, position: 1 },
      { id: "named", kind: "CQ", title: "JFQ not a section quiz", total: 100, position: 2 },
    ];
    const row = (assessment_id: string, student_id: string, score: number): Score => ({ assessment_id, student_id, grade: null, score, absent: false, requiz_done: false });
    const map = buildScoreMap([
      row("jfq", "a", 90), row("jfq", "b", 80), row("jfq", "c", 70), row("jfq", "d", 60),
      row("named", "d", 90), row("named", "c", 80), row("named", "b", 70), row("named", "a", 40),
    ]);
    expect(leaderboard(papers, students, map).find((row) => row.studentId === "a")).toMatchObject({ sq: 1, cq: 0 });
  });
  it("a practice student stays out of the class average", () => {
    const paper: Assessment = { id: "p", kind: "SQ", title: "SQ1a", total: 10, position: 1 };
    const real: Student = { id: "a", student_number: "HLC230009", class_label: "S4A", class_number: 1, name: "Nadia" };
    const dummy: Student = { id: "m", student_number: "math", class_label: "S4A", class_number: 99, name: "Math Test", practice: true };
    const map = buildScoreMap([
      { assessment_id: "p", student_id: "a", grade: null, score: 8, absent: false, requiz_done: false },
      { assessment_id: "p", student_id: "m", grade: null, score: 0, absent: false, requiz_done: false },
    ]);
    expect(assessmentStats(paper, [real, dummy], map)).toMatchObject({ n: 1, mean: 80, low: 80, high: 80, absent: 0 });
    const spread = buildScoreMap([
      { assessment_id: "p", student_id: "a", grade: null, score: 6, absent: false, requiz_done: false },
      { assessment_id: "p", student_id: "b", grade: null, score: 10, absent: false, requiz_done: false },
      { assessment_id: "p", student_id: "m", grade: null, score: 0, absent: false, requiz_done: false },
    ]);
    const other: Student = { id: "b", student_number: "HLC230010", class_label: "S4A", class_number: 2, name: "Ken" };
    expect(assessmentStats(paper, [real, other, dummy], spread)).toMatchObject({ n: 2, low: 60, high: 100, mean: 80 });
    expect(studentMarkPercent({ kind: "SQ", absent: false, grade: null, score: 18, total: 20 })).toBe(90);
    expect(studentMarkPercent({ kind: "HW", absent: false, grade: "A-", score: null, total: null })).toBe(90);
    expect(studentMarkPercent({ kind: "SQ", absent: true, grade: null, score: null, total: 20 })).toBeNull();
    expect(classRangeBar(40, 70, 100, 90)).toMatchObject({ low: 0, high: 100 });
    expect(classRangeBar(40, 70, 100, 90)?.mine).toBeCloseTo((50 / 60) * 100);
    expect(classRangeBar(null, 70, 100, 90)).toBeNull();
    const fail: Assessment = { id: "q", kind: "CQ", title: "Chapter 1 CQ", total: 28, position: 2 };
    const failMap = buildScoreMap([{ assessment_id: "q", student_id: "m", grade: null, score: 10, absent: false, requiz_done: false }]);
    const items = requizItems([fail], [dummy], failMap);
    const letter = requizOutbound([{ assessmentId: "q", studentId: "m" }], items, [dummy]);
    expect(letter).toMatchObject([{ to: "math@hlc.edu.hk", subject: "Re-quiz today after school" }]);
  });
});
