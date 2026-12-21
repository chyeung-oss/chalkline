export type GuidePage = "dashboard" | "honors" | "quizzes";

export type GuideStep = { title: string; lines: string[] };

/** Short walkthroughs. The facts match the student tutorial for each page. */
export const PAGE_GUIDE: Record<GuidePage, { heading: string; steps: GuideStep[] }> = {
  dashboard: {
    heading: "How to use My dashboard",
    steps: [
      {
        title: "Welcome back",
        lines: [
          "The first line is Welcome back, then your name.",
          "Your profile photo sits on that same row, at the far right.",
          "You see your own marks. You do not see another student's score.",
        ],
      },
      {
        title: "The report card",
        lines: [
          "The page says The mark that will appear on the report card. That number is out of 200.",
          "A1, A2, and A3 are each out of 200.",
          "If A1 is missing, that box says Not yet available. If A3 is missing, that box says Not yet available.",
          "If you have not passed, the page says You just need to get 50% for your exam to pass! The number is the exam percentage you still need. It is at least 50%.",
          "If you have already passed, that line is not there. A short cheer stays.",
        ],
      },
      {
        title: "Overall ranking",
        lines: [
          "Overall ranking shows your own place in large type. That place still shows when you are 11th or lower.",
          "The list under it shows only places 10 or better. A tie at 10th is still on the list.",
          "A small cartoon, 32px, sits beside a name in that list when that student has a profile photo. A student with no photo has no picture.",
        ],
      },
      {
        title: "Across the term and Marks",
        lines: [
          "Across the term is a chart. It shows your percentage and the class average. Other students' scores stay hidden.",
          "You can show All papers, Homework, Chapter Quiz (CQ), Section Quiz (SQ), or Tests and Exams.",
          "You can show All marks, Below the class mean, Failed, under 50%, or Top three. Top three here means quizzes where you placed in the top three. A place needs at least 50%.",
          "The report card mark and your ranking stay for the whole term. They do not change when you pick a filter.",
          "The table has Date, Work, Score, Class average, and Total. Homework shows the letter entered for you. A blank homework says not yet entered. An absence says ABS.",
          "You do not see Daily performance. You can see Mock exam, with your other marks, under Tests and Exams.",
        ],
      },
    ],
  },
  honors: {
    heading: "How to use Honors",
    steps: [
      {
        title: "Quizzes leaderboard",
        lines: [
          "This page is the quizzes leaderboard.",
          "The heading is Quizzes leaderboard. You see the top three names. Each name has a Chapter count and a Section count.",
          "A small cartoon, 32px, sits beside a name here when that student has a profile photo. A student with no photo has no picture.",
          "You see names for the top places. You do not see their scores.",
        ],
      },
      {
        title: "Quiz cards",
        lines: [
          "Each quiz card lists the top three names. The same 32px portrait sits beside every name on those cards. A student with no photo still has no picture.",
          "Each quiz card shows the top three names. Scores of other students are not shown.",
          "Your top three lists only the quizzes where you placed. It does not list every quiz.",
        ],
      },
      {
        title: "Exam papers",
        lines: [
          "Exam papers shows class figures only. Your own scores stay on My dashboard.",
          "Your profile photo is again on the Welcome back row, at the far right.",
        ],
      },
    ],
  },
  quizzes: {
    heading: "How to use Quizzes",
    steps: [
      {
        title: "Two tabs",
        lines: [
          "This page has two tabs: Upload corrections and Re-quiz progress.",
          "Your profile photo is on the Welcome back row, at the far right.",
        ],
      },
      {
        title: "Upload corrections",
        lines: [
          "The note says Add a photo of each corrected page before the deadline. Homework does not need a photo.",
          "You upload for chapter quizzes, section quizzes, tests, and exams. Homework never needs a photo.",
          "Correct only the wrong answers on the original paper. A wrong answer has a red cross, a red semi-tick, or red brackets. A page that is all red ticks needs no extra writing. You can upload that page as the original.",
          "Add a photo of each page.",
          "No photo yet: Not submitted. Photos are saved and not yet approved: Submitted. You can still add pages. Every saved page is approved: Submitted and seen. The upload box is removed. If you are excused: No correction needed. There is no upload box.",
        ],
      },
      {
        title: "Re-quiz progress",
        lines: [
          "The note says Every re-quiz. A tick means it is finished.",
          "The list has finished papers and papers still to do.",
          "A finished paper has a ticked box. A paper that is not done has an empty box. The box is display-only. You cannot tick it yourself.",
        ],
      },
    ],
  },
};
