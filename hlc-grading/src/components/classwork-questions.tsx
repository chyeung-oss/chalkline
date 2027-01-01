import type { ClassworkDraftQuestion, ClassworkKind } from "@/lib/classwork";
import { addClassworkQuestion, canAddClassworkQuestion, canRemoveClassworkQuestion, removeClassworkQuestion } from "@/lib/classwork";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ClassworkQuestions({
  questions,
  onChange,
  onImage,
}: {
  questions: ClassworkDraftQuestion[];
  onChange: (questions: ClassworkDraftQuestion[]) => void;
  onImage: (index: number, file: File) => void;
}) {
  return (
    <div className="space-y-4">
      {questions.map((question, index) => (
        <div key={question.id} className="space-y-2 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-medium">Question {index + 1}</p>
            <Select value={question.kind} onValueChange={(value) => onChange(questions.map((item, itemIndex) => itemIndex === index ? { ...item, kind: value as ClassworkKind } : item))}>
              <SelectTrigger className="h-11 w-44" aria-label={`Question ${index + 1} type`}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mc">MC</SelectItem>
                <SelectItem value="short">Short answer</SelectItem>
                <SelectItem value="long">Long question</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              className="ml-auto min-h-11 min-w-11"
              disabled={!canRemoveClassworkQuestion(questions.length)}
              aria-label={`Delete question ${index + 1}`}
              onClick={() => onChange(removeClassworkQuestion(questions, index))}
            >
              Delete question
            </Button>
          </div>
          <div>
            <Label htmlFor={`question-image-${question.id}`}>Question image</Label>
            <Input id={`question-image-${question.id}`} className="mt-1" type="file" accept="image/*" onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              onImage(index, file);
            }} />
            {question.image ? <img src={question.image} alt={`Question ${index + 1}`} className="mt-3 max-h-64 rounded-md border" /> : null}
          </div>
          <div>
            <Label htmlFor={`question-answer-${question.id}`}>{question.kind === "long" ? "Marking notes" : "Answer"}</Label>
            <Textarea id={`question-answer-${question.id}`} className="mt-1" value={question.answer} onChange={(event) => onChange(questions.map((item, itemIndex) => itemIndex === index ? { ...item, answer: event.target.value } : item))} />
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="min-h-11 min-w-11"
        disabled={!canAddClassworkQuestion(questions.length)}
        onClick={() => onChange(addClassworkQuestion(questions))}
      >
        Add question
      </Button>
    </div>
  );
}
