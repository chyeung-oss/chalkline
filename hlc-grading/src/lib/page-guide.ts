export type GuidePage = "dashboard" | "honors" | "quizzes";

export type GuideStep = { title: string; line: string; target: string };

/** Facts match the student tutorial. How to use shows each note on the box it explains. */
export const PAGE_GUIDE: Record<GuidePage, { heading: string; steps: GuideStep[] }> = {
  dashboard: {
    heading: "How to use My dashboard",
    steps: [
      { title: "Welcome back", line: "The first line is Welcome back, then your name. You see your own marks. You do not see another student's score.", target: "welcome" },
      { title: "Your profile photo", line: "Your profile photo sits on that same row, at the far right. If you have no photo yet, you must take a camera photo each time you sign in before you can use the site. This photo will later be made into an AI icon. After it is saved, you cannot change it, and you are not asked again. Until that icon is ready, the page says Verification in process. A student with no photo shows a gray HLC icon and No icon yet.", target: "profile-photo" },
      { title: "The report card", line: "The page says The mark that will appear on the report card. That number is out of 200.", target: "report-card" },
      { title: "A1, A2, and A3", line: "A1, A2, and A3 are each out of 200. If A1 is missing, that box says Not yet available. If A3 is missing, that box says Not yet available.", target: "report-parts" },
      { title: "The pass line", line: "If you have not passed, the page says You just need to get 50% for your exam to pass! The number is the exam percentage you still need. It is at least 50%. If you have already passed, that line is not there. A short cheer stays.", target: "pass-line" },
      { title: "Top three and homework A", line: "Under the pass line, Top three, section quizzes, Top three, chapter quizzes, and Homework A show how many times you earned each. A cartoon sits beside each count.", target: "honor-counts" },
      { title: "Overall ranking", line: "Overall ranking shows your own place in large type. That place still shows when you are 11th or lower.", target: "overall-ranking" },
      { title: "The ranking list", line: "The list under it shows only places 10 or better. A tie at 10th is still on the list. A cartoon, 64px, sits beside a name in that list when that student has an AI icon. A saved photo that is not an icon yet says Verification in process. A student with no photo shows a gray HLC icon and No icon yet.", target: "ranking-list" },
      { title: "Across the term", line: "Across the term is a chart. It shows your percentage and the class average. Other students' scores stay hidden. Paper names stay hidden until you touch or click a point. Then that paper's name appears, such as SQ1a, CQ4, or JFQ 3.", target: "term-chart" },
      { title: "Show papers", line: "You can show All papers, Homework, Chapter Quiz (CQ), Section Quiz (SQ), or Tests and Exams. You do not see Daily performance. You can see Mock exam, with your other marks, under Tests and Exams.", target: "paper-filters" },
      { title: "Show marks", line: "You can show All marks, Below the class mean, Failed, under 50%, or Top three. Top three here means quizzes where you placed in the top three. A place needs at least 50%. The report card mark and your ranking stay for the whole term. They do not change when you pick a filter.", target: "mark-filters" },
      { title: "Marks", line: "Each paper shows your mark in a circle, the total beside it, and a bar with the class Low, Mean, and High. Two cards sit side by side when the screen is wide enough. Homework shows the letter entered for you, and the class Low, Mean, and High as letters. A blank homework says not yet entered. An absence says ABS.", target: "marks-table" },
    ],
  },
  honors: {
    heading: "How to use Honors",
    steps: [
      { title: "Welcome back", line: "Your profile photo is again on the Welcome back row, at the far right.", target: "welcome" },
      { title: "Quizzes leaderboard", line: "This page is the quizzes leaderboard. The heading is Quizzes leaderboard. You see the top three names. Each name has a Chapter count and a Section count. You see names for the top places. You do not see their scores.", target: "leaderboard" },
      { title: "Leaderboard pictures", line: "A cartoon, 64px, sits beside a name here when that student has an AI icon. A saved photo that is not an icon yet says Verification in process. A student with no photo shows a gray HLC icon and No icon yet.", target: "leaderboard" },
      { title: "Quiz cards", line: "Each quiz card lists the top three names. The same 64px portrait sits beside every name on those cards. A saved photo that is not an icon yet says Verification in process. A student with no photo shows a gray HLC icon and No icon yet. Scores of other students are not shown.", target: "quiz-cards" },
      { title: "Your top three", line: "Your top three lists only the quizzes where you placed. It does not list every quiz.", target: "your-top-three" },
      { title: "Exam papers", line: "Exam papers shows class figures only. Your own scores stay on My dashboard.", target: "exam-papers" },
    ],
  },
  quizzes: {
    heading: "How to use Quizzes",
    steps: [
      { title: "Welcome back", line: "Your profile photo is on the Welcome back row, at the far right.", target: "welcome" },
      { title: "Two tabs", line: "This page has two tabs: Upload corrections and Re-quiz progress.", target: "quiz-tabs" },
      { title: "Upload corrections", line: "The note says Add a photo of each corrected page before the deadline. Homework does not need a photo. You upload for chapter quizzes, section quizzes, tests, and exams. Homework never needs a photo.", target: "upload-corrections" },
      { title: "Correct the paper", line: "Correct only the wrong answers on the original paper. A wrong answer has a red cross, a red semi-tick, or red brackets. A page that is all red ticks needs no extra writing. You can upload that page as the original. Add a photo of each page.", target: "upload-corrections" },
      { title: "The line on the paper", line: "No photo yet: Not submitted. Photos are saved and not yet approved: Submitted. You can still add pages. Every saved page is approved: Submitted and seen. The upload box is removed. If you are excused: No correction needed. There is no upload box.", target: "upload-corrections" },
      { title: "Re-quiz progress", line: "The note says Every re-quiz. A tick means it is finished. The list has finished papers and papers still to do. A finished paper has a ticked box. A paper that is not done has an empty box. The box is display-only. You cannot tick it yourself.", target: "requiz-progress" },
    ],
  },
};
