import { GuideNote } from "@/components/guide-note";
import { ChapterQuizArt, HomeworkArt, SectionQuizArt } from "@/components/page-art";

const rows = [
  ["Top three, section quizzes", "sq", SectionQuizArt],
  ["Top three, chapter quizzes", "cq", ChapterQuizArt],
  ["Homework A", "hwA", HomeworkArt],
] as const;

/** The three honor counts, with a cartoon beside each one. */
export function HonorCounts({ sq, cq, hwA }: { sq: number; cq: number; hwA: number }) {
  const values = { sq, cq, hwA };
  return (
    <div className="mt-4 flex flex-1 flex-col">
      <dl data-guide="honor-counts" className="flex flex-1 flex-col justify-evenly gap-3">
        {rows.map(([label, key, Art]) => (
          <div key={label} className="flex min-h-16 items-center gap-3 rounded-xl bg-primary/10 px-3 py-2">
            <Art />
            <dt className="min-w-0 flex-1 text-base leading-snug">{label}</dt>
            <dd className="font-serif text-2xl font-semibold tabular-nums">{values[key]}</dd>
          </div>
        ))}
      </dl>
      <GuideNote target="honor-counts" />
    </div>
  );
}
