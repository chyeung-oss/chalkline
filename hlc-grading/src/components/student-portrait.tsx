import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { generatePortrait, getListedPortraitIndex, getListedPortraitThumb, getPortrait, savePortrait } from "@/lib/grading.functions";
import { readPortraitThumbCache, writePortraitThumbCache } from "@/lib/portrait-cache";
import { PORTRAIT_STEP_TIMEOUT_MS, portraitStepPercent, withPortraitTimeout, type PortraitStepId } from "@/lib/portrait-progress";
import { Button } from "@/components/ui/button";
import { CameraSetupArt } from "@/components/page-art";

const freshPortrait = { staleTime: 0, refetchOnMount: "always" as const };

export function useOwnPortrait() {
  const getFn = useServerFn(getPortrait);
  return useQuery({ queryKey: ["portrait"], queryFn: () => getFn(), ...freshPortrait });
}

export function useListedPortraits(classId: string) {
  const indexFn = useServerFn(getListedPortraitIndex);
  const thumbFn = useServerFn(getListedPortraitThumb);
  return useQuery({
    queryKey: ["listed-portraits", classId],
    queryFn: async () => {
      const index = await indexFn({ data: { classId } });
      const images = await Promise.all(index.map(async (row) => {
        const cached = await readPortraitThumbCache(row.studentNumber, row.updatedAt);
        if (cached) return { studentNumber: row.studentNumber, image: cached, updatedAt: row.updatedAt };
        const thumb = await thumbFn({ data: { classId, studentNumber: row.studentNumber, updatedAt: row.updatedAt } });
        if (!thumb) return null;
        await writePortraitThumbCache(thumb.studentNumber, thumb.updatedAt, thumb.image);
        return thumb;
      }));
      return images.filter((row): row is { studentNumber: string; image: string; updatedAt: string } => row != null);
    },
    staleTime: 60_000,
  });
}

export function portraitSrc(image: string | null | undefined): string | null {
  return image ? `data:image/jpeg;base64,${image}` : null;
}

type ListedPortrait = { studentNumber: string; image: string; updatedAt?: string };

export function listedPortraitSrc(
  portraits: ListedPortrait[] | undefined,
  studentNumber: string | null | undefined,
): string | null {
  return boardPortrait({ portraits, studentNumber, isMe: false, mine: undefined })?.src ?? null;
}

/** The stored cartoon for a listed place. The signed-in student's own file wins when both are loaded, so an older copy is not kept. */
export function boardPortrait(input: {
  portraits: ListedPortrait[] | undefined;
  studentNumber: string | null | undefined;
  isMe: boolean;
  mine: { image?: string | null; status?: string; updatedAt?: string | null } | undefined;
}): { src: string; version: string } | null {
  const hit = input.studentNumber && input.portraits
    ? input.portraits.find((row) => row.studentNumber.toLowerCase() === input.studentNumber?.toLowerCase())
    : undefined;
  const listed = hit?.image ? { src: portraitSrc(hit.image)!, version: hit.updatedAt || hit.image } : null;
  const mine = input.isMe && input.mine?.status !== "pending" && input.mine?.image
    ? { src: portraitSrc(input.mine.image)!, version: input.mine.updatedAt || input.mine.image }
    : null;
  return mine ?? listed;
}

/** Leaderboard default. Drawn in the page. No portrait is generated or stored. */
export function DefaultIcon() {
  return (
    <span className="inline-flex shrink-0 flex-col items-center gap-0.5">
      <span
        className="default-icon inline-flex size-8 shrink-0 items-center justify-center rounded-sm bg-neutral-300 text-[8px] font-semibold leading-none text-neutral-600 ring-2 ring-neutral-400"
        aria-hidden="true"
      >
        HLC
      </span>
      <span className="max-w-[4.5rem] text-center text-[10px] leading-tight text-muted-foreground">No icon yet.</span>
    </span>
  );
}

/** 32px, smaller than the 128px picture beside Welcome back. A missing icon uses the gray HLC default. */
export function PortraitMark({ src, version }: { src: string | null; version?: string }) {
  if (!src) return <DefaultIcon />;
  return <img key={version ?? src} src={src} alt="" loading="lazy" className="size-8 shrink-0 rounded-sm object-cover" />;
}

const GUIDE = ["Face the camera", "Face inside the frame", "Good light", "Hold still"] as const;

/** Live camera, with a face example and the four ways to take a clear picture. */
export function PortraitCamera({ onClose, onCapture }: { onClose: () => void; onCapture: (jpegBase64: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user" } });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // The preview stays attached if playback waits for the next tap.
        }
      } catch {
        if (!cancelled) {
          toast.error("The camera could not be opened.");
          onCloseRef.current();
        }
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };
  }, []);

  function takePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth < 2 || video.videoHeight < 2) {
      toast.error("Could not read that photo.");
      return;
    }
    const side = Math.min(video.videoWidth, video.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      toast.error("Could not read that photo.");
      return;
    }
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, side, side);
    const data = canvas.toDataURL("image/jpeg", 0.92);
    onCapture(data.slice(data.indexOf(",") + 1));
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="portrait-camera-title" className="fixed inset-0 z-50 overflow-auto bg-background p-4">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 md:flex-row md:items-center">
        <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-md bg-muted">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            onLoadedMetadata={() => setReady(true)}
            className="size-full object-cover [transform:scaleX(-1)]"
            aria-label="Camera"
          />
          <div className="pointer-events-none absolute inset-[14%] rounded-[50%] border-4 border-white shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" />
        </div>
        <div className="flex w-full max-w-sm flex-col gap-4">
          <h2 id="portrait-camera-title" className="text-lg font-medium">Take your photo</h2>
          <figure className="flex items-center gap-3">
            <svg viewBox="0 0 72 72" className="size-20 shrink-0" aria-hidden="true">
              <rect x="4" y="4" width="64" height="64" rx="8" fill="#e7e5e4" />
              <ellipse cx="36" cy="36" rx="18" ry="24" fill="none" stroke="#1c1917" strokeWidth="2" />
              <circle cx="36" cy="34" r="10" fill="#fdba74" />
              <circle cx="32" cy="33" r="1.2" fill="#1c1917" />
              <circle cx="40" cy="33" r="1.2" fill="#1c1917" />
              <path d="M32 38.5c1.4 1.6 2.6 2.2 4 2.2s2.6-.6 4-2.2" fill="none" stroke="#1c1917" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
            <figcaption className="text-sm font-medium">Example</figcaption>
          </figure>
          <ul className="space-y-1 text-sm">
            {GUIDE.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-11 min-w-11" disabled={!ready} onClick={takePhoto}>Take photo</Button>
            <Button type="button" variant="outline" className="min-h-11 min-w-11" onClick={onClose}>Close</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

const SETUP_LINES = ["Face the camera", "Face inside the frame", "Good light", "Hold still"] as const;

/** Shown after sign-in when the student has no picture yet. The rest of the site stays closed. */
export function PortraitSetup() {
  return (
    <section className="mx-auto max-w-lg space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-4">
          <h1 className="font-serif text-3xl font-semibold">Set your profile picture</h1>
          <p className="text-base">The camera is the only way to take it. There is no file upload.</p>
          <ul className="space-y-1 text-base">
            {SETUP_LINES.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
        <CameraSetupArt />
      </div>
      <div className="flex justify-center">
        <StudentPortrait />
      </div>
    </section>
  );
}

/** The signed-in student's picture, on the welcome row. A tap opens the camera. */
export function StudentPortrait() {
  const queryClient = useQueryClient();
  const portrait = useOwnPortrait();
  const generateFn = useServerFn(generatePortrait);
  const saveFn = useServerFn(savePortrait);
  const [camera, setCamera] = useState(false);
  const [step, setStep] = useState<PortraitStepId | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const busy = step != null && step !== "saved" && failed == null;
  const src = busy ? null : portraitSrc(portrait.data?.image);
  const percent = step ? portraitStepPercent(step) : null;

  async function runSave(image: string) {
    setFailed(null);
    setStep("photo-ready");
    const previous = queryClient.getQueryData(["portrait"]);
    queryClient.setQueryData(["portrait"], { image: null, status: "pending" as const });
    try {
      setStep("sending");
      const generating = generateFn({ data: { image } });
      setStep("generating");
      await withPortraitTimeout(generating, PORTRAIT_STEP_TIMEOUT_MS.generating);
      setStep("saving");
      const result = await withPortraitTimeout(saveFn(), PORTRAIT_STEP_TIMEOUT_MS.saving);
      setStep("saved");
      queryClient.setQueryData(["portrait"], { image: result.image, status: "ready" as const, updatedAt: result.updatedAt });
      void queryClient.invalidateQueries({ queryKey: ["listed-portraits"] });
      setStep(null);
    } catch (error) {
      queryClient.setQueryData(["portrait"], previous);
      const message = error instanceof Error ? error.message : "Could not save your picture.";
      setFailed(message);
      setStep(null);
      toast.error(message);
    }
  }

  return (
    <div className="flex max-w-40 flex-col items-end gap-1">
      <button
        type="button"
        data-guide="profile-photo"
        className="relative inline-flex size-32 min-h-11 min-w-11 cursor-pointer items-center justify-center overflow-hidden rounded-md border bg-muted"
        aria-label={busy ? "Verification in process." : src ? "Your profile picture" : "Take your profile picture"}
        disabled={busy}
        onClick={() => {
          setFailed(null);
          setCamera(true);
        }}
      >
        {busy ? (
          <span className="px-3 text-center text-sm font-medium">Verification in process.</span>
        ) : src ? (
          <img src={src} alt="" className="size-full object-cover" />
        ) : (
          <span className="px-2 text-center text-sm text-muted-foreground">Photo</span>
        )}
      </button>
      {busy && percent != null && percent < 100 ? (
        <p className="text-right text-sm font-medium tabular-nums" aria-live="polite">{percent}%</p>
      ) : null}
      {failed ? <p className="text-right text-sm text-destructive" role="alert">{failed}</p> : null}
      {camera ? (
        <PortraitCamera
          onClose={() => setCamera(false)}
          onCapture={(image) => {
            setCamera(false);
            void runSave(image);
          }}
        />
      ) : null}
    </div>
  );
}
