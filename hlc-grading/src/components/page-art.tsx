import { cn } from "@/lib/utils";

type ArtProps = { className?: string };

const cream = "var(--primary-foreground)";
const teal = "var(--primary)";
const paper = "var(--card)";
const wash = "var(--accent)";

/** Cream notebook and pencil, drawn for the teal sign-in panel. */
export function SignInArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 280 168" className={cn("h-auto w-full max-w-xs", className)} aria-hidden="true">
      <rect x="18" y="22" width="168" height="124" rx="10" fill={cream} />
      <rect x="18" y="22" width="22" height="124" rx="8" fill={wash} />
      <path d="M56 52h108M56 72h108M56 92h84M56 112h96" fill="none" stroke={teal} strokeWidth="3" strokeLinecap="round" opacity="0.45" />
      <g transform="rotate(18 196 88)">
        <rect x="186" y="28" width="18" height="86" rx="3" fill={wash} />
        <path d="M186 114h18l-9 20z" fill={cream} />
        <path d="M191 126h10l-5 10z" fill={teal} />
      </g>
      <rect x="214" y="28" width="52" height="44" rx="8" fill={cream} />
      <rect x="224" y="50" width="8" height="12" rx="1" fill={teal} />
      <rect x="236" y="42" width="8" height="20" rx="1" fill={teal} />
      <rect x="248" y="46" width="8" height="16" rx="1" fill={teal} />
    </svg>
  );
}

/** Camera and a face outline for the first-login picture page. */
export function CameraSetupArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 160 128" className={cn("h-28 w-36 shrink-0", className)} aria-hidden="true">
      <rect x="8" y="28" width="144" height="88" rx="14" fill={wash} />
      <rect x="22" y="42" width="116" height="60" rx="10" fill={paper} />
      <rect x="58" y="14" width="44" height="22" rx="6" fill={teal} />
      <circle cx="80" cy="72" r="22" fill={wash} />
      <circle cx="80" cy="72" r="14" fill={teal} />
      <circle cx="80" cy="72" r="6" fill={cream} />
      <ellipse cx="80" cy="70" rx="10" ry="13" fill="none" stroke={cream} strokeWidth="2" />
      <circle cx="118" cy="50" r="4" fill={teal} />
    </svg>
  );
}

/** Blank report card. No marks are drawn on it. */
export function ReportCardArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 112 128" className={cn("h-28 w-24 shrink-0", className)} aria-hidden="true">
      <rect x="10" y="8" width="92" height="112" rx="8" fill={wash} />
      <rect x="18" y="16" width="76" height="96" rx="6" fill={paper} stroke={teal} strokeWidth="2" />
      <rect x="28" y="28" width="56" height="8" rx="2" fill={teal} opacity="0.7" />
      <path d="M28 52h56M28 68h56M28 84h40" fill="none" stroke={teal} strokeWidth="3" strokeLinecap="round" opacity="0.35" />
      <circle cx="78" cy="96" r="10" fill={teal} />
      <path d="M73 96l3.5 3.5 8-8" fill="none" stroke={cream} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Three-step podium for the Honors page. Names stay on the board, not on the picture. */
export function HonorsArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 140 96" className={cn("h-20 w-28 shrink-0", className)} aria-hidden="true">
      <rect x="8" y="52" width="36" height="36" rx="4" fill={wash} />
      <rect x="52" y="28" width="36" height="60" rx="4" fill={teal} />
      <rect x="96" y="42" width="36" height="46" rx="4" fill={wash} />
      <path d="M70 10l4 10h10l-8 6 3 10-9-6-9 6 3-10-8-6h10z" fill={teal} />
      <circle cx="26" cy="44" r="6" fill={teal} opacity="0.55" />
      <circle cx="114" cy="34" r="6" fill={teal} opacity="0.55" />
    </svg>
  );
}

/** Empty quiz paper. Used when there is no placement or no quiz yet. */
export function HonorsEmptyArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 96 80" className={cn("mx-auto h-16 w-20", className)} aria-hidden="true">
      <rect x="14" y="8" width="68" height="64" rx="6" fill={paper} stroke={teal} strokeWidth="2" />
      <path d="M26 28h44M26 42h44M26 56h28" fill="none" stroke={teal} strokeWidth="3" strokeLinecap="round" opacity="0.4" />
      <circle cx="70" cy="58" r="8" fill={wash} stroke={teal} strokeWidth="2" />
    </svg>
  );
}

/** Empty correction page for the Quizzes upload tab. */
export function CorrectionEmptyArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 96 80" className={cn("mx-auto h-16 w-20", className)} aria-hidden="true">
      <rect x="16" y="10" width="52" height="60" rx="5" fill={paper} stroke={teal} strokeWidth="2" />
      <path d="M26 28h32M26 40h32M26 52h20" fill="none" stroke={teal} strokeWidth="3" strokeLinecap="round" opacity="0.4" />
      <path d="M58 48l22-22 8 8-22 22H58z" fill={wash} stroke={teal} strokeWidth="2" strokeLinejoin="round" />
      <path d="M80 26l8 8" fill="none" stroke={teal} strokeWidth="2" />
    </svg>
  );
}

/** Empty re-quiz list. */
export function RequizEmptyArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 96 80" className={cn("mx-auto h-16 w-20", className)} aria-hidden="true">
      <rect x="18" y="12" width="60" height="56" rx="8" fill={wash} />
      <rect x="26" y="20" width="44" height="40" rx="5" fill={paper} />
      <path d="M36 40l8 8 16-18" fill="none" stroke={teal} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="72" cy="18" r="7" fill={teal} />
      <path d="M69 18h6" fill="none" stroke={cream} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
