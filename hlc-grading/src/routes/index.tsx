import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { portalRoleFromUser } from "@/lib/scoring";
import { markUnknownAccount } from "@/lib/unknown-account";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "HLC Grading Portal" },
      { name: "description", content: "Teacher and student grading portal for HLC." },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const navigate = useNavigate();
  useEffect(() => {
    let cancel = false;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (cancel) return;
      if (!data.user) {
        void navigate({ to: "/auth", replace: true });
        return;
      }
      const role = portalRoleFromUser(data.user).role;
      if (role === "none") {
        await supabase.auth.signOut();
        markUnknownAccount();
        if (!cancel) void navigate({ to: "/auth", replace: true });
        return;
      }
      void navigate({ to: role === "teacher" ? "/entry" : "/dashboard", replace: true });
    });
    return () => {
      cancel = true;
    };
  }, [navigate]);

  return (
    <main className="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_480px]">
      <div className="flex flex-col justify-between bg-primary p-12 text-primary-foreground">
        <div className="text-sm font-medium opacity-80">S4A 2026-2028 DSE Mathematics</div>
        <div>
          <h1 className="text-5xl font-semibold leading-tight">Grading Portal</h1>
          <p className="mt-4 max-w-md text-lg opacity-85">Your marks are in, the ranking is set, and the top three are named.</p>
        </div>
        <div className="text-xs opacity-60">Sign in with your school Gmail.</div>
      </div>
      <div className="flex items-center justify-center bg-background p-8">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">HLC Grading</h2>
          <p className="mt-1 text-sm text-muted-foreground">Teachers enter marks. Students open their own scores with their school address.</p>
          <Link to="/auth" className="mt-6 inline-flex h-11 items-center justify-center rounded-md bg-primary px-4 text-base font-medium text-primary-foreground">Sign in</Link>
        </div>
      </div>
    </main>
  );
}
