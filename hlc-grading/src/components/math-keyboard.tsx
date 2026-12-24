import { Button } from "@/components/ui/button";

const KEYS = [
  { label: "7", insert: "7" },
  { label: "8", insert: "8" },
  { label: "9", insert: "9" },
  { label: "÷", insert: "÷" },
  { label: "4", insert: "4" },
  { label: "5", insert: "5" },
  { label: "6", insert: "6" },
  { label: "×", insert: "×" },
  { label: "1", insert: "1" },
  { label: "2", insert: "2" },
  { label: "3", insert: "3" },
  { label: "−", insert: "-" },
  { label: "0", insert: "0" },
  { label: ".", insert: "." },
  { label: "=", insert: "=" },
  { label: "+", insert: "+" },
  { label: "x", insert: "x" },
  { label: "y", insert: "y" },
  { label: "(", insert: "(" },
  { label: ")", insert: ")" },
  { label: "√", insert: "√" },
  { label: "^", insert: "^" },
  { label: "²", insert: "²" },
  { label: "³", insert: "³" },
  { label: "/", insert: "/" },
  { label: "π", insert: "π" },
] as const;

const SHORTCUTS = [
  { label: "Power", insert: "^" },
  { label: "Square root", insert: "√" },
  { label: "Square", insert: "²" },
  { label: "Cube", insert: "³" },
] as const;

export function MathKeyboard({
  disabled,
  onInsert,
  onDelete,
}: {
  disabled: boolean;
  onInsert: (text: string) => void;
  onDelete: () => void;
}) {
  return (
    <div className="mt-3 space-y-2 rounded-md border bg-secondary/60 p-3" aria-label="Math keyboard">
      <p className="text-sm text-muted-foreground">Math keyboard</p>
      <div className="flex flex-wrap gap-2">
        {SHORTCUTS.map((shortcut) => (
          <Button key={shortcut.label} type="button" variant="outline" className="min-h-11" disabled={disabled} onClick={() => onInsert(shortcut.insert)}>
            {shortcut.label}
          </Button>
        ))}
        <Button type="button" variant="outline" className="min-h-11" disabled={disabled} onClick={onDelete}>
          Delete
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {KEYS.map((key) => (
          <Button key={key.label} type="button" variant="outline" className="min-h-11 min-w-11 text-base" disabled={disabled} onClick={() => onInsert(key.insert)}>
            {key.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
