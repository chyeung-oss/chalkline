import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { identityFromEmail } from "@/lib/scoring";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "HLC Grading Portal" },
      { name: "description", content: "Teacher and student grading portal for HLC." },
    ],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    throw redirect({ to: identityFromEmail(data.user.email).role === "teacher" ? "/entry" : "/dashboard" });
  },
  component: () => null,
});
