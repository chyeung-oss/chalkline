import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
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

const PREVIEW_EMAIL = "chyeung@hlc.edu.hk";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState(PREVIEW_EMAIL);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const schoolEmail = email.trim();
    if (parseSchoolEmail(schoolEmail).kind === "none") {
      toast.error("Use your school address at hlc.edu.hk.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email: schoolEmail, password });
        if (error) { toast.error(error.message); return; }
        navigate({ to: "/", replace: true });
      } else {
        const { error } = await supabase.auth.signUp({ email: schoolEmail, password, options: { emailRedirectTo: window.location.origin } });
        if (error) { toast.error(error.message); return; }
        setSent(true);
      }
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
          <h2 className="text-2xl font-semibold">{mode === "in" ? "Sign in" : "Create your account"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Use your school Gmail. Students sign in as their HLC number, for example HLC230009@hlc.edu.hk. The teacher signs in as chyeung@hlc.edu.hk.</p>
          {sent ? (
            <div className="mt-6 rounded-md border bg-accent p-4 text-sm text-accent-foreground">
              Check your inbox at <b>{email}</b> and click the confirmation link, then sign in.
            </div>
          ) : (
            <form id="hlc-signin" data-no-reload="" onSubmit={submit} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">School Gmail</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>{mode === "in" ? "Sign in" : "Create account"}</Button>
            </form>
          )}
          <p className="mt-4 text-sm text-muted-foreground">Type that Gmail address and your password. One-click Google sign-in is not turned on for this project yet.</p>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "in" ? "First time here? " : "Already have an account? "}
            <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => { setMode(mode === "in" ? "up" : "in"); setSent(false); }}>
              {mode === "in" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
