import { grokApiKey, grokResponseText, parseGrokMark, type ClassworkKind, type ClassworkMark } from "@/lib/classwork";

const GROK_URL = "https://api.grok.com/v1/responses";
const GROK_MODEL = "grok-4.7";

export async function markClassworkAnswer(input: {
  kind: ClassworkKind;
  prompt: string;
  answer: string;
  response: string;
  choices?: string[] | null;
}): Promise<{ mark: ClassworkMark; note: string } | null> {
  const key = grokApiKey();
  if (!key) return null;
  const steps = input.kind === "long"
    ? "Mark this long question by the marking steps. Award right if the steps are met, partial if some steps are met, and wrong if the steps are not met. In note, write the step comments."
    : "Mark this answer at once. Use right or wrong.";
  const prompt = [
    "You mark one classwork answer.",
    steps,
    "Reply with JSON only: {\"mark\":\"right\"|\"wrong\"|\"partial\",\"note\":\"short reason or step comments\"}.",
    `Question type: ${input.kind}`,
    `Question: ${input.prompt}`,
    input.choices?.length ? `Choices: ${input.choices.join(" | ")}` : "",
    `Answer or marking steps: ${input.answer}`,
    `Student response: ${input.response}`,
  ].filter(Boolean).join("\n");

  const response = await fetch(GROK_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ model: GROK_MODEL, input: prompt }),
  });
  if (!response.ok) return null;
  return parseGrokMark(grokResponseText(await response.json()));
}
