import { useRef, useState } from "react";
import { MathKeyboard } from "@/components/math-keyboard";
import { Textarea } from "@/components/ui/textarea";
import { applyTypedPower, deleteMathText, insertMathText, isDigitText, toSuperscript } from "@/lib/math-insert";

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
  const [powerOn, setPowerOn] = useState(false);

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
    const nextText = powerOn ? toSuperscript(text) : text;
    const { start, end } = caret();
    apply(insertMathText(value, nextText, start, end));
    if (powerOn && !isDigitText(text)) setPowerOn(false);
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
        onChange={(event) => {
          if (!powerOn) {
            onChange(event.target.value);
            return;
          }
          const typed = applyTypedPower(value, event.target.value);
          onChange(typed.value);
          setPowerOn(typed.stay);
        }}
      />
      <MathKeyboard
        disabled={disabled}
        powerOn={powerOn}
        onInsert={insert}
        onDelete={remove}
        onPower={() => setPowerOn((current) => !current)}
      />
    </div>
  );
}
