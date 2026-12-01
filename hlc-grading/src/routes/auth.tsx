import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { portalRoleFromUser } from "@/lib/scoring";
import { takeUnknownAccount } from "@/lib/unknown-account";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in · HLC Grading Portal" },
      { name: "description", content: "Sign in with the school Google account already open in this browser." },
      { property: "og:title", content: "Sign in · HLC Grading Portal" },
      { property: "og:description", content: "Sign in with the school Google account already open in this browser." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (takeUnknownAccount()) setDenied(true);
    let cancel = false;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (cancel || !data.user) return;
      if (portalRoleFromUser(data.user).role === "none") {
        await supabase.auth.signOut();
        if (!cancel) setDenied(true);
        return;
      }
      void navigate({ to: "/", replace: true });
    });
    return () => {
      cancel = true;
    };
  }, [navigate]);

  async function signInWithGoogle() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
        queryParams: { hd: "hlc.edu.hk" },
      },
    });
    if (error) {
      toast.error(error.message);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_480px]">
      <div className="hidden flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex">
        <div className="text-sm font-medium tracking-wide opacity-80">HLC · Mathematics</div>
        <div>
          <h1 className="text-5xl font-semibold leading-tight">Grading Portal</h1>
          <p className="mt-4 max-w-md text-lg opacity-85">Scores, WebSAMS marks, honors and re-quizzes for every class, in one calm place.</p>
        </div>
        <div className="text-xs opacity-60">Sign in with the Google account already open in this browser.</div>
      </div>
      <div className="flex items-center justify-center bg-background p-8">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Use the school Gmail already signed in on this browser. The teacher is chyeung@hlc.edu.hk. A student is their HLC number, for example HLC230009@hlc.edu.hk.
          </p>
          {denied ? (
            <p className="mt-6 text-sm text-muted-foreground">This Google account is not on the class list.</p>
          ) : null}
          <Button type="button" className="mt-6 w-full" disabled={busy} onClick={() => void signInWithGoogle()}>
            {busy ? "Opening Google…" : "Sign in with Google"}
          </Button>
        </div>
      </div>
    </div>
  );
}
