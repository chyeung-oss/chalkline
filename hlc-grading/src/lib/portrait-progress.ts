/** Real save steps. The image API does not report its own progress. 100% is only after the picture is saved. */
export const PORTRAIT_STEPS = [
  { id: "photo-ready", percent: 25 },
  { id: "sending", percent: 50 },
  { id: "generating", percent: 75 },
  { id: "saving", percent: 90 },
  { id: "saved", percent: 100 },
] as const;

export type PortraitStepId = (typeof PORTRAIT_STEPS)[number]["id"];

export function portraitStepPercent(step: PortraitStepId): number {
  return PORTRAIT_STEPS.find((item) => item.id === step)?.percent ?? 0;
}

/** A hung save must stop. Generating can take close to a minute. */
export const PORTRAIT_STEP_TIMEOUT_MS = {
  generating: 90_000,
  saving: 30_000,
} as const;

export function withPortraitTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Could not save your picture.")), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
