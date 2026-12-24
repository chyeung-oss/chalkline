import { Button } from "@/components/ui/button";
import { PAGE_GUIDE, type GuidePage } from "@/lib/page-guide";
import { useAppState } from "@/lib/app-state";
import { useGuide } from "@/lib/guide-state";

/** Student-only. Opens numbered notes on the boxes of this page. */
export function HowToUse({ page }: { page: GuidePage }) {
  const { role } = useAppState();
  const guide = useGuide();
  if (role !== "student" || !guide) return null;
  const heading = PAGE_GUIDE[page].heading;

  return (
    <div className="flex w-full flex-col items-end gap-3">
      <Button type="button" variant="outline" className="min-h-11 min-w-11" aria-expanded={guide.open} onClick={() => guide.setOpen(!guide.open)}>
        {guide.open ? "Close" : "How to use"}
      </Button>
      {guide.open ? (
        <div className="w-full rounded-2xl border border-primary bg-card px-4 py-3 text-left" role="status">
          <p className="font-serif text-xl font-semibold">{heading}</p>
          <p className="mt-1 text-sm text-muted-foreground">Each numbered note sits on the box it explains. The page stays where it is.</p>
        </div>
      ) : null}
    </div>
  );
}
