import { MC_CHOICES, type McChoice } from "@/lib/classwork";
import { Button } from "@/components/ui/button";

export function McChoices({
  value,
  disabled,
  onChoose,
}: {
  value: string;
  disabled: boolean;
  onChoose: (choice: McChoice) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Choose A, B, C, or D">
      {MC_CHOICES.map((choice) => {
        const selected = value === choice;
        return (
          <Button
            key={choice}
            type="button"
            variant={selected ? "default" : "outline"}
            className="min-h-11 text-lg"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onChoose(choice)}
          >
            {choice}
          </Button>
        );
      })}
    </div>
  );
}
