import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { parseSchoolEmail } from "@/lib/scoring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in · HLC Grading Portal" },
      { name: "description", content: "Sign in with your school Gmail to see grades and records." },
      { property: "og:title", content: "Sign in · HLC Grading Portal" },
      { property: "og:description", content: "Sign in with your school email to see grades and records." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let cancel = false;
    void supabase.auth.getUser().then(({ data }) => {
      if (!cancel && data.user) void navigate({ to: "/", replace: true });
    });
    return () => {
      cancel = true;
    };
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const schoolEmail = email.trim();
    if (parseSchoolEmail(schoolEmail).kind === "none") {
      toast.error("Use your school address at hlc.edu.hk.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: schoolEmail,
        options: { emailRedirectTo: window.location.origin, shouldCreateUser: true },
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      setSent(true);
    } finally {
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
        <div className="text-xs opacity-60">Sign in with your school Gmail.</div>
      </div>
      <div className="flex items-center justify-center bg-background p-8">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-1 text-sm text-muted-foreground">Use your school Gmail. No password. Students use their HLC number, for example HLC230009@hlc.edu.hk. The teacher uses chyeung@hlc.edu.hk.</p>
          {sent ? (
            <div className="mt-6 rounded-md border bg-accent p-4 text-sm text-accent-foreground">
              Check <b>{email}</b> and open the sign-in link. That email is how the portal knows who you are.
            </div>
          ) : (
            <form id="hlc-signin" data-no-reload="" onSubmit={submit} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">School Gmail</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="HLC230009@hlc.edu.hk" />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending link…" : "Email me a sign-in link"}</Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
