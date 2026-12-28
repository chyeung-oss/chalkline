import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getListedPortraitIndex, getListedPortraitThumb, getPortrait, getPreviewPortrait, savePortrait } from "@/lib/grading.functions";
import { useAppState } from "@/lib/app-state";
import { canSetPortrait } from "@/lib/portrait-gate";
import { PORTRAIT_EDGE } from "@/lib/portrait";
import { readPortraitThumbCache, writePortraitThumbCache } from "@/lib/portrait-cache";
import { Button } from "@/components/ui/button";

const freshPortrait = { staleTime: 0, refetchOnMount: "always" as const };

export type ListedPortrait = { studentNumber: string; image: string | null; updatedAt?: string; status?: string };
export type BoardPicture = { src: string | null; version: string; pending?: boolean };

export function useOwnPortrait() {
  const getFn = useServerFn(getPortrait);
  return useQuery({ queryKey: ["portrait"], queryFn: () => getFn(), ...freshPortrait });
}

/** The picture on a student screen. A teacher preview loads that student's icon, not the teacher's. */
export function useStudentScreenPortrait(studentNumber: string | null | undefined) {
  const { role } = useAppState();
  const own = useOwnPortrait();
  const previewFn = useServerFn(getPreviewPortrait);
  const preview = useQuery({
    queryKey: ["preview-portrait", studentNumber],
    queryFn: () => previewFn({ data: { studentNumber: studentNumber! } }),
    enabled: role === "teacher" && !!studentNumber,
    ...freshPortrait,
  });
  return role === "teacher" ? preview : own;
}

export function useListedPortraits(classId: string) {
  const indexFn = useServerFn(getListedPortraitIndex);
  const thumbFn = useServerFn(getListedPortraitThumb);
  return useQuery({
    queryKey: ["listed-portraits", classId],
    queryFn: async () => {
      const index = await indexFn({ data: { classId } });
      const images: Array<ListedPortrait | null> = await Promise.all(index.map(async (row) => {
        if (row.status === "pending") return { studentNumber: row.studentNumber, image: null, updatedAt: row.updatedAt, status: "pending" };
        const cached = await readPortraitThumbCache(row.studentNumber, row.updatedAt);
        if (cached) return { studentNumber: row.studentNumber, image: cached, updatedAt: row.updatedAt, status: "ready" };
        const thumb = await thumbFn({ data: { classId, studentNumber: row.studentNumber, updatedAt: row.updatedAt } });
        if (!thumb) return null;
        await writePortraitThumbCache(thumb.studentNumber, thumb.updatedAt, thumb.image);
        return { studentNumber: thumb.studentNumber, image: thumb.image, updatedAt: thumb.updatedAt, status: "ready" };
      }));
      return images.filter((row): row is ListedPortrait => row != null);
    },
    staleTime: 60_000,
  });
}

export function portraitSrc(image: string | null | undefined): string | null {
  return image ? `data:image/jpeg;base64,${image}` : null;
}

export function listedPortraitSrc(
  portraits: ListedPortrait[] | undefined,
  studentNumber: string | null | undefined,
): string | null {
  return boardPortrait({ portraits, studentNumber, isMe: false, mine: undefined })?.src ?? null;
}

/** The converted icon for a listed place. A saved camera photo stays hidden until that icon exists. */
export function boardPortrait(input: {
  portraits: ListedPortrait[] | undefined;
  studentNumber: string | null | undefined;
  isMe: boolean;
  mine: { image?: string | null; status?: string; updatedAt?: string | null } | undefined;
}): BoardPicture | null {
  if (input.isMe && input.mine?.status === "pending") {
    return { src: null, version: input.mine.updatedAt || "pending", pending: true };
  }
  const hit = input.studentNumber && input.portraits
    ? input.portraits.find((row) => row.studentNumber.toLowerCase() === input.studentNumber?.toLowerCase())
    : undefined;
  if (hit?.status === "pending") return { src: null, version: hit.updatedAt || "pending", pending: true };
  const listed = hit?.image ? { src: portraitSrc(hit.image)!, version: hit.updatedAt || hit.image } : null;
  const mine = input.isMe && input.mine?.status !== "pending" && input.mine?.image
    ? { src: portraitSrc(input.mine.image)!, version: input.mine.updatedAt || input.mine.image }
    : null;
  return mine ?? listed;
}

/** Leaderboard pictures are 64px, large enough to see, and still smaller than the 128px welcome picture. */
export const BOARD_ICON_CLASS = "size-16";

/** Leaderboard default. Drawn in the page. No portrait is generated or stored. */
export function DefaultIcon() {
  return (
    <span className="inline-flex shrink-0 flex-col items-center gap-0.5">
      <span
        className={`default-icon inline-flex ${BOARD_ICON_CLASS} shrink-0 items-center justify-center rounded-md bg-neutral-300 text-sm font-semibold leading-none text-neutral-600 ring-2 ring-neutral-400`}
        aria-hidden="true"
      >
        HLC
      </span>
      <span className="max-w-[5.5rem] text-center text-xs leading-tight text-muted-foreground">No icon yet.</span>
    </span>
  );
}

/** 64px, smaller than the 128px picture beside Welcome back. A missing photo uses the gray HLC default. A saved photo waiting for the AI icon says Verification in process. */
export function PortraitMark({ src, version, pending = false }: { src: string | null; version?: string; pending?: boolean }) {
  if (pending) {
    return (
      <span className={`inline-flex ${BOARD_ICON_CLASS} shrink-0 items-center justify-center rounded-md border bg-muted px-1 text-center text-[10px] font-medium leading-tight`}>
        Verification in process.
      </span>
    );
  }
  if (!src) return <DefaultIcon />;
  return <img key={version ?? src} src={src} alt="" loading="lazy" className={`${BOARD_ICON_CLASS} shrink-0 rounded-md object-cover`} />;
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
    const edge = Math.min(side, PORTRAIT_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = edge;
    canvas.height = edge;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      toast.error("Could not read that photo.");
      return;
    }
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, edge, edge);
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

/** Shown after sign-in when the student has no saved photo. The rest of the site stays closed until the photo is saved. */
export function PortraitSetup() {
  return (
    <section className="mx-auto max-w-lg space-y-4">
      <h1 className="font-serif text-3xl font-semibold">Set your profile picture</h1>
      <p className="text-base">The camera is the only way to take it. There is no file upload.</p>
      <p className="text-base">This photo will later be made into an AI icon.</p>
      <ul className="space-y-1 text-base">
        {SETUP_LINES.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <StudentPortrait />
    </section>
  );
}

/** The signed-in student's picture, on the welcome row. A tap opens the camera while no icon is saved. The Math tester can tap again to replace it. */
function saveMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "Could not save your picture.";
  if (message.includes("invalid_type") || message.includes("expected object")) return "Could not save your picture.";
  return message;
}

/** Read-only welcome picture for the teacher student view. Same icon rules as the student. */
export function PreviewPortrait({ studentNumber }: { studentNumber: string }) {
  const portrait = useStudentScreenPortrait(studentNumber);
  const pending = portrait.data?.status === "pending";
  const src = pending ? null : portraitSrc(portrait.data?.image);
  return (
    <div data-guide="profile-photo" className="flex max-w-40 flex-col items-end gap-1">
      {pending ? (
        <span className="inline-flex size-32 items-center justify-center rounded-md border bg-muted px-3 text-center text-sm font-medium">Verification in process.</span>
      ) : src ? (
        <img src={src} alt="" className="size-32 rounded-md object-cover" />
      ) : (
        <>
          <span
            className="default-icon inline-flex size-32 shrink-0 items-center justify-center rounded-md bg-neutral-300 text-lg font-semibold leading-none text-neutral-600 ring-2 ring-neutral-400"
            aria-hidden="true"
          >
            HLC
          </span>
          <span className="text-center text-sm text-muted-foreground">No icon yet.</span>
        </>
      )}
    </div>
  );
}

export function StudentPortrait() {
  const queryClient = useQueryClient();
  const { role, email } = useAppState();
  const portrait = useOwnPortrait();
  const saveFn = useServerFn(savePortrait);
  const [camera, setCamera] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const pending = portrait.data?.status === "pending";
  const src = pending ? null : portraitSrc(portrait.data?.image);
  const canSave = canSetPortrait(role, portrait.data?.image, email, portrait.data?.status);

  async function runSave(image: string) {
    setFailed(null);
    setSaving(true);
    try {
      const result = await saveFn({ data: { image } });
      queryClient.setQueryData(["portrait"], { image: null, status: "pending" as const, updatedAt: result.updatedAt });
      void queryClient.invalidateQueries({ queryKey: ["listed-portraits"] });
    } catch (error) {
      const message = saveMessage(error);
      setFailed(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-guide="profile-photo" className="flex max-w-40 flex-col items-end gap-1">
      {pending || saving ? (
        canSave && !saving ? (
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 cursor-pointer flex-col items-center"
            aria-label="Take your profile picture"
            onClick={() => {
              setFailed(null);
              setCamera(true);
            }}
          >
            <span className="inline-flex size-32 items-center justify-center rounded-md border bg-muted px-3 text-center text-sm font-medium">Verification in process.</span>
          </button>
        ) : (
          <span className="inline-flex size-32 items-center justify-center rounded-md border bg-muted px-3 text-center text-sm font-medium">Verification in process.</span>
        )
      ) : src && !canSave ? (
        <img src={src} alt="" className="size-32 rounded-md object-cover" />
      ) : (
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 cursor-pointer flex-col items-center gap-0.5"
          aria-label="Take your profile picture"
          disabled={portrait.isPending}
          onClick={() => {
            setFailed(null);
            setCamera(true);
          }}
        >
          {src ? (
            <img src={src} alt="" className="size-32 rounded-md object-cover" />
          ) : (
            <span
              className="default-icon inline-flex size-32 shrink-0 items-center justify-center rounded-md bg-neutral-300 text-lg font-semibold leading-none text-neutral-600 ring-2 ring-neutral-400"
              aria-hidden="true"
            >
              HLC
            </span>
          )}
          {src ? null : <span className="text-center text-sm text-muted-foreground">No icon yet.</span>}
        </button>
      )}
      {failed ? <p className="text-right text-sm text-destructive" role="alert">{failed}</p> : null}
      {camera && canSave ? (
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
