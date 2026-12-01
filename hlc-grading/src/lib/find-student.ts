export interface FindableStudent { name: string; class_number: number }

function rank(student: FindableStudent, query: string): number {
  const name = student.name.trim().toLowerCase();
  const words = name.split(/\s+/).filter(Boolean);
  const compact = words.join("");
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  const qCompact = q.replace(/\s+/g, "");
  if (!qCompact) return Number.POSITIVE_INFINITY;
  const classNumber = String(student.class_number);
  if (/^\d+$/.test(q) && classNumber === q) return 0;
  if (name.startsWith(q)) return 1;
  if (words.some((word) => word.startsWith(q))) return 2;
  if (compact.includes(qCompact)) return 3;
  if (/^\d+$/.test(q) && classNumber.startsWith(q)) return 4;
  return Number.POSITIVE_INFINITY;
}

/** First student in the current list order. The list is not sorted. */
export function findStudentIndex(students: readonly FindableStudent[], query: string): number {
  let best = Number.POSITIVE_INFINITY;
  let index = -1;
  students.forEach((student, i) => {
    const score = rank(student, query);
    if (score < best) {
      best = score;
      index = i;
    }
  });
  return index;
}
