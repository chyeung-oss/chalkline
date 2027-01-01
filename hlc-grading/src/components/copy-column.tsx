import { useRef, type ReactNode } from "react";

/** One column, one value per line. Pasting into Excel keeps a single column. */
export function columnCopyText(values: readonly string[]): string {
  return values.join("\n");
}

/** Copy one ranking column. Selecting or copying takes only these stored values. */
export function copyColumnHandlers(values: readonly string[]) {
  const text = columnCopyText(values);
  return {
    text,
    onPointerDown: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      void navigator.clipboard?.writeText(text);
    },
    onCopy: (event: { preventDefault: () => void; stopPropagation: () => void; clipboardData?: { setData: (type: string, value: string) => void } | null }) => {
      event.preventDefault();
      event.stopPropagation();
      event.clipboardData?.setData("text/plain", text);
    },
  };
}

/** A mark column. Selecting or copying it takes only these values. Shown marks may count up or glow. */
export function CopyColumn({ label, values, shown }: { label: string; values: readonly string[]; shown?: readonly ReactNode[] }) {
  const valuesRef = useRef<HTMLDivElement>(null);
  const text = columnCopyText(values);
  function selectColumn() {
    const node = valuesRef.current;
    const selection = window.getSelection();
    if (!node || !selection) return;
    node.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  return (
    <div
      role="group"
      aria-label={label}
      className="min-w-[7.5rem]"
      onPointerDown={(event) => {
        event.preventDefault();
        selectColumn();
      }}
      onCopy={(event) => {
        event.preventDefault();
        event.stopPropagation();
        event.clipboardData?.setData("text/plain", text);
      }}
    >
      <div className="select-none border-b py-2 text-right text-sm text-muted-foreground">{label}</div>
      <div ref={valuesRef} tabIndex={0} className="cursor-copy outline-none">
        {values.map((value, index) => (
          <div key={`${index}:${value}`} className="border-b py-2 text-right font-medium tabular-nums">{shown?.[index] ?? value}</div>
        ))}
      </div>
    </div>
  );
}
