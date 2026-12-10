import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getPortrait, savePortrait } from "@/lib/grading.functions";

/** The signed-in student's cartoon, at the top right of the student site. */
export function StudentPortrait() {
  const queryClient = useQueryClient();
  const getFn = useServerFn(getPortrait);
  const saveFn = useServerFn(savePortrait);
  const portrait = useQuery({ queryKey: ["portrait"], queryFn: () => getFn() });
  const save = useMutation({
    mutationFn: (image: string) => saveFn({ data: { image } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["portrait"], { image: result.image });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save your picture."),
  });
  const image = portrait.data?.image;
  return (
    <label className="relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-sm border bg-muted" aria-label={image ? "Your profile picture" : "Add your profile picture"}>
      {image ? (
        <img src={`data:image/jpeg;base64,${image}`} alt="" className="size-full object-cover" style={{ imageRendering: "pixelated" }} />
      ) : (
        <span className="px-1 text-center text-[10px] leading-tight text-muted-foreground">{save.isPending ? "Saving" : "Photo"}</span>
      )}
      <input
        type="file"
        accept="image/jpeg,image/png,image/*"
        className="sr-only"
        disabled={save.isPending}
        aria-label={image ? "Replace your profile picture" : "Add your profile picture"}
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
