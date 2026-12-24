import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { portalRoleFromUser } from "@/lib/scoring";
import { markUnknownAccount } from "@/lib/unknown-account";
import { CLASSROOM_TITLE, afterSignInPath, classworkHome, gradesHome, saveClassroomNext, seesClassroomHome, takeClassroomNext, type ClassroomArea } from "@/lib/classroom";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: CLASSROOM_TITLE },
      { name: "description", content: "Choose Classwork or Grades." },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [role, setRole] = useState<string>("none");
  const [email, setEmail] = useState("");
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let cancel = false;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (cancel) return;
      if (!data.user) {
        setSignedIn(false);
        setReady(true);
        return;
      }
      const identity = portalRoleFromUser(data.user);
      if (identity.role === "none") {
        await supabase.auth.signOut();
        markUnknownAccount();
        if (!cancel) void navigate({ to: "/auth", replace: true });
        return;
      }
      if (!seesClassroomHome(identity.role, data.user.email)) {
        takeClassroomNext();
        void navigate({ to: afterSignInPath(identity.role, data.user.email), replace: true });
        return;
      }
      const next = takeClassroomNext();
      if (next === "grades") {
        void navigate({ to: gradesHome(identity.role), replace: true });
        return;
      }
      if (next === "classwork") {
        const home = classworkHome(identity.role, data.user.email);
        if (home) {
          void navigate({ to: home, replace: true });
          return;
        }
        setBlocked(true);
      }
      setSignedIn(true);
      setRole(identity.role);
      setEmail(data.user.email ?? "");
      setReady(true);
    });
    return () => {
      cancel = true;
    };
  }, [navigate]);

  function openArea(area: ClassroomArea) {
    setBlocked(false);
    if (!signedIn) {
      saveClassroomNext(area);
      void navigate({ to: "/auth" });
      return;
    }
    if (area === "grades") {
      void navigate({ to: gradesHome(role) });
      return;
    }
    const home = classworkHome(role, email);
    if (!home) {
      setBlocked(true);
      return;
    }
    void navigate({ to: home });
  }

  async function signOut() {
    await supabase.auth.signOut();
    setSignedIn(false);
    setRole("none");
    setEmail("");
    setBlocked(false);
  }

  return (
    <main className="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_480px]">
      <div className="flex flex-col justify-between bg-primary p-12 text-primary-foreground">
        <div className="text-sm font-medium opacity-80">S4A 2026-2028 DSE Mathematics</div>
        <div>
          <h1 className="text-5xl font-semibold leading-tight">{CLASSROOM_TITLE}</h1>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button type="button" className="bg-primary-foreground text-primary hover:bg-primary-foreground/90" disabled={!ready} onClick={() => openArea("classwork")}>Classwork</Button>
            <Button type="button" className="bg-primary-foreground text-primary hover:bg-primary-foreground/90" disabled={!ready} onClick={() => openArea("grades")}>Grades</Button>
          </div>
        </div>
        <div className="text-xs opacity-60">Sign in with your school Gmail.</div>
      </div>
      <div className="flex items-center justify-center bg-background p-8">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Choose one</h2>
          <p className="mt-1 text-sm text-muted-foreground">Classwork and Grades stay separate.</p>
          {blocked ? <p className="mt-6 text-sm text-muted-foreground">Classwork is not open for this account.</p> : null}
          {signedIn ? (
            <Button type="button" variant="outline" className="mt-6" onClick={() => void signOut()}>Sign out</Button>
          ) : (
            <p className="mt-6 text-sm text-muted-foreground">Use your school Google account.</p>
          )}
        </div>
      </div>
    </main>
  );
}
