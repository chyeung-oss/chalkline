import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { studentSignInOptions } from "@/lib/google-auth";
import { portalRoleFromUser } from "@/lib/scoring";
import { takeUnknownAccount } from "@/lib/unknown-account";
import { afterSignInPath } from "@/lib/classroom";
import { Button } from "@/components/ui/button";
import { SignInArt } from "@/components/page-art";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in, HLC Grading Portal" },
      { name: "description", content: "Your marks are in, the ranking is set, and the top three are named." },
      { property: "og:title", content: "Sign in, HLC Grading Portal" },
      { property: "og:description", content: "Your marks are in, the ranking is set, and the top three are named." },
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
      const identity = portalRoleFromUser(data.user);
      if (identity.role === "none") {
        await supabase.auth.signOut();
        if (!cancel) setDenied(true);
        return;
      }
      void navigate({ to: afterSignInPath(identity.role, data.user.email), replace: true });
    });
    return () => {
      cancel = true;
    };
  }, [navigate]);

  async function signInWithGoogle() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth(studentSignInOptions(window.location.origin));
    if (error) {
      toast.error(error.message);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_480px]">
      <div className="flex min-h-[70vh] flex-col bg-primary p-12 text-primary-foreground lg:min-h-screen">
        <div className="text-sm font-medium opacity-80">S4A 2026-2028 DSE Mathematics</div>
        <div className="flex flex-1 items-center">
          <div>
            <h1 className="text-5xl font-semibold leading-tight">Grading Portal</h1>
            <p className="mt-4 max-w-md text-lg opacity-85">Your marks are in, the ranking is set, and the top three are named.</p>
            <SignInArt className="mt-8" />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center bg-background p-8">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-2 text-base text-muted-foreground">Use your school Google account.</p>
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
