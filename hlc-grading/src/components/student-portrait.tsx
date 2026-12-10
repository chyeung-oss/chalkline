import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getPortrait, savePortrait } from "@/lib/grading.functions";
import { cn } from "@/lib/utils";

export function useOwnPortrait() {
  const getFn = useServerFn(getPortrait);
  return useQuery({ queryKey: ["portrait"], queryFn: () => getFn() });
}

export function portraitSrc(image: string | null | undefined): string | null {
  return image ? `data:image/jpeg;base64,${image}` : null;
}

/** A small copy of the signed-in student's own picture. Other students are not shown. */
export function PortraitMark({ src }: { src: string | null }) {
  if (!src) return null;
  return <img src={src} alt="" className="size-8 shrink-0 rounded-sm object-cover" />;
}

/** The signed-in student's picture, under Sign out. */
export function StudentPortrait() {
  const queryClient = useQueryClient();
  const portrait = useOwnPortrait();
  const saveFn = useServerFn(savePortrait);
  const save = useMutation({
    mutationFn: (image: string) => saveFn({ data: { image } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["portrait"], { image: result.image });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save your picture."),
  });
  const src = portraitSrc(portrait.data?.image);
  return (
    <label className={cn("relative inline-flex size-32 cursor-pointer items-center justify-center overflow-hidden rounded-md border bg-muted", save.isPending && "opacity-70")} aria-label={src ? "Your profile picture" : "Add your profile picture"}>
      {src ? (
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <span className="px-2 text-center text-sm text-muted-foreground">{save.isPending ? "Saving" : "Photo"}</span>
      )}
      <input
        type="file"
        accept="image/jpeg,image/png,image/*"
        className="sr-only"
        disabled={save.isPending}
        aria-label={src ? "Replace your profile picture" : "Add your profile picture"}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void file.arrayBuffer().then((buffer) => {
            const bytes = new Uint8Array(buffer);
            let binary = "";
            for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            return save.mutateAsync(btoa(binary));
          }).catch((error) => toast.error(error instanceof Error ? error.message : "Could not read that photo."));
        }}
      />
    </label>
  );
}
