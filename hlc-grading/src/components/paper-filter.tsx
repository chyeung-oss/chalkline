import { GuideNote } from "@/components/guide-note";
import { PAPER_GROUPS, togglePaper, type MarkFocus } from "@/lib/paper-filter";
import { cn } from "@/lib/utils";

const chip = "inline-flex min-h-11 items-center rounded-md border px-4 text-left text-base transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={cn(chip, pressed ? "border-primary bg-primary text-primary-foreground" : "border-input bg-secondary text-secondary-foreground hover:bg-accent")}>
      {children}
    </button>
  );
}

export function PaperFilter({
  selected,
  onSelected,
  focus,
  onFocus,
  hint,
  groups = PAPER_GROUPS,
  trailing,
}: {
  selected: string[];
  onSelected: (ids: string[]) => void;
  focus?: MarkFocus;
  onFocus?: (focus: MarkFocus) => void;
  hint: string;
  groups?: readonly { id: string; label: string }[];
  trailing?: { label: string; pressed: boolean; onClick: () => void };
}) {
  const groupIds = new Set(groups.map((group) => group.id));
  const picked = selected.filter((id) => groupIds.has(id));
  const all = picked.length === 0;
  return (
    <section className="rounded-lg border bg-card p-5" data-guide="paper-filters">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Show</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="mt-3" role="group" aria-label="Papers">
        <div className="mb-2 text-sm font-medium text-muted-foreground">Papers</div>
        <div className="flex flex-wrap gap-2">
          <Chip pressed={all} onClick={() => onSelected([])}>All papers</Chip>
          {groups.map((group) => (
            <Chip key={group.id} pressed={!all && picked.includes(group.id)} onClick={() => onSelected(togglePaper(picked, group.id))}>
              {group.label}
            </Chip>
          ))}
          {trailing && <Chip pressed={trailing.pressed} onClick={trailing.onClick}>{trailing.label}</Chip>}
        </div>
      </div>
      {onFocus && focus && (
        <div className="mt-4" role="radiogroup" aria-label="Which marks" data-guide="mark-filters">
          <div className="mb-2 text-sm font-medium text-muted-foreground">Marks</div>
          <div className="flex flex-wrap gap-2">
            <Chip pressed={focus === "all"} onClick={() => onFocus("all")}>All marks</Chip>
            <Chip pressed={focus === "below-mean"} onClick={() => onFocus("below-mean")}>Below the class mean</Chip>
            <Chip pressed={focus === "failed"} onClick={() => onFocus("failed")}>Failed, under 50%</Chip>
            <Chip pressed={focus === "top3"} onClick={() => onFocus("top3")}>Top three</Chip>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {focus === "below-mean" && "Your percentage is under the class average. Absent work stays hidden."}
            {focus === "failed" && "Under 50%. Absent work stays hidden."}
            {focus === "top3" && "Quizzes where you placed in the top three. A place needs at least 50%."}
            {focus === "all" && "Choose Homework to see only your letters. Absent homework stays ABS, and a blank stays not yet entered."}
          </p>
          <GuideNote target="mark-filters" />
        </div>
      )}
      <GuideNote target="paper-filters" />
    </section>
  );
}
