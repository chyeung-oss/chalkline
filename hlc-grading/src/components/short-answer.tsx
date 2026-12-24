import { useRef } from "react";
import { MathKeyboard } from "@/components/math-keyboard";
import { Textarea } from "@/components/ui/textarea";
import { deleteMathText, insertMathText } from "@/lib/math-insert";

export function ShortAnswer({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);

  function apply(next: { value: string; caret: number }) {
    onChange(next.value);
    requestAnimationFrame(() => {
      const node = field.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(next.caret, next.caret);
    });
  }

  function caret() {
    const node = field.current;
    if (!node || document.activeElement !== node) return { start: value.length, end: value.length };
    return { start: node.selectionStart ?? value.length, end: node.selectionEnd ?? value.length };
  }

  function insert(text: string) {
    const { start, end } = caret();
    apply(insertMathText(value, text, start, end));
  }

  function remove() {
    const { start, end } = caret();
    apply(deleteMathText(value, start, end));
  }

  return (
    <div>
      <Textarea
        ref={field}
        value={value}
        disabled={disabled}
        aria-label="Type the answer"
        placeholder="Type the answer"
        className="min-h-24"
        onChange={(event) => onChange(event.target.value)}
      />
      <MathKeyboard disabled={disabled} onInsert={insert} onDelete={remove} />
    </div>
  );
}
