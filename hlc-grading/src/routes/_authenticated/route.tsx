import { createFileRoute, getRouteApi, Link, Outlet, redirect, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, EyeOff, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { portalRoleFromUser } from "@/lib/scoring";
import { markUnknownAccount } from "@/lib/unknown-account";
import { AppStateProvider, useAppState } from "@/lib/app-state";
import { getRoster, listClasses, recordStudentVisit } from "@/lib/grading.functions";
import { PortraitSetup, useOwnPortrait } from "@/components/student-portrait";
import { studentMustSetPortrait } from "@/lib/portrait-gate";
import { canOpenClassworkDoing } from "@/lib/classwork";
import { CLASSROOM_TITLE, blockedClassworkPath, seesClassroomHome } from "@/lib/classroom";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const identity = portalRoleFromUser(data.user);
    if (identity.role === "none") {
      await supabase.auth.signOut();
      markUnknownAccount();
      throw redirect({ to: "/auth" });
    }
    return { email: data.user.email ?? "", role: identity.role };
  },
  component: Layout,
});

const api = getRouteApi("/_authenticated");

function Layout() {
  const { email, role } = api.useRouteContext();
  return (
    <AppStateProvider role={role} email={email}>
      <Shell />
    </AppStateProvider>
  );
}

function Shell() {
  const { role, email, classId, setClassId, previewStudentId, setPreviewStudentId } = useAppState();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const listFn = useServerFn(listClasses);
  const rosterFn = useServerFn(getRoster);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => listFn(), enabled: role === "teacher" });
  const roster = useQuery({
    queryKey: ["roster", classId],
    queryFn: () => rosterFn({ data: { classId: classId! } }),
    enabled: role === "teacher" && !!classId,
  });

  useEffect(() => {
    const first = classes.data?.[0];
    if (!classId && first) setClassId(first.id);
  }, [classes.data, classId, setClassId]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const portrait = useOwnPortrait();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const classworkArea = path === "/classwork" || path.startsWith("/classwork/");
  const teacherOnlyPath = path === "/entry" || path.startsWith("/classes/");
  const visitFn = useServerFn(recordStudentVisit);
  useEffect(() => {
    if (role !== "teacher" && teacherOnlyPath) navigate({ to: "/dashboard", replace: true });
    if (!classworkArea) return;
    if (!canOpenClassworkDoing(role, email)) {
      navigate({ to: blockedClassworkPath(role, email), replace: true });
      return;
    }
    if (path === "/classwork" && role !== "teacher") navigate({ to: "/classwork/do", search: { set: undefined }, replace: true });
  }, [role, teacherOnlyPath, classworkArea, path, email, navigate]);
  useEffect(() => {
    if (role !== "student") return;
    void visitFn().catch(() => undefined);
  }, [role, path, visitFn]);

  const links = classworkArea
    ? (role === "teacher"
      ? [
          { to: "/classwork", label: "Classwork" },
        ]
      : [
          { to: "/classwork/do", label: "Classwork" },
        ])
    : role === "teacher"
    ? [
        { to: "/entry", label: "Data Entry" },
        { to: "/dashboard", label: "Dashboard" },
        { to: "/honors", label: "Honors" },
        { to: "/requiz", label: "Quizzes" },
        { to: "/classes/new", label: "Class Management" },
      ] as const
    : [
        { to: "/dashboard", label: "My dashboard" },
        { to: "/honors", label: "Honors" },
        { to: "/requiz", label: "Quizzes" },
      ] as const;

  const noClass = role === "teacher" && classes.data?.length === 0;

  if (role === "student" && portrait.isPending) {
    return (
      <div className="min-h-screen">
        <header className="border-b bg-card">
          <div className="mx-auto flex min-h-14 max-w-7xl items-center justify-between px-6 py-2">
            <span className="font-serif text-lg font-semibold text-primary">{classworkArea ? "Classwork" : "HLC Grading"}</span>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={signOut}><LogOut className="size-4" />Sign out</Button>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-8"><p>Loading…</p></main>
      </div>
    );
  }

  if (studentMustSetPortrait(role, portrait.data?.image, portrait.data?.status)) {
    return (
      <div className="min-h-screen">
        <header className="border-b bg-card">
          <div className="mx-auto flex min-h-14 max-w-7xl items-center justify-between px-6 py-2">
            <span className="font-serif text-lg font-semibold text-primary">{classworkArea ? "Classwork" : "HLC Grading"}</span>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={signOut}><LogOut className="size-4" />Sign out</Button>
          </div>
        </header>
        <main className="student-play mx-auto max-w-7xl px-6 py-8">
          <PortraitSetup />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-6 py-2">
          <Link to={seesClassroomHome(role, email) ? "/" : "/dashboard"} className="inline-flex min-h-11 shrink-0 items-center font-serif text-lg font-semibold text-primary">{classworkArea ? CLASSROOM_TITLE : "HLC Grading"}</Link>
          <nav className="flex flex-wrap items-center gap-1">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                activeProps={{ className: "bg-accent font-medium text-accent-foreground" }}>{l.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            {role === "teacher" && (
              <Select value={classId ?? ""} onValueChange={(v) => { setClassId(v); setPreviewStudentId(null); }}>
                <SelectTrigger className="h-11 w-44" aria-label="Class"><SelectValue placeholder={noClass ? "No class yet" : "Choose a class"} /></SelectTrigger>
                <SelectContent>{classes.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            )}
            <span className="hidden text-xs text-muted-foreground xl:inline">{email}</span>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={signOut}><LogOut className="size-4" />Sign out</Button>
          </div>
        </div>
        {role === "teacher" && classId && !classworkArea && (
          <div className={previewStudentId ? "border-t bg-warning-soft" : "border-t bg-muted/60"}>
            <div className="mx-auto flex min-h-10 max-w-7xl flex-wrap items-center gap-3 px-6 py-2 text-sm">
              {previewStudentId ? <Eye className="size-4" /> : <EyeOff className="size-4 text-muted-foreground" />}
              <span className="text-muted-foreground">Student view preview</span>
              <Select value={previewStudentId ?? "off"} onValueChange={(v) => setPreviewStudentId(v === "off" ? null : v)}>
                <SelectTrigger className="h-11 w-72 bg-card" aria-label="Preview as student"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">Off — teacher view</SelectItem>
                  {roster.data?.map((s) => <SelectItem key={s.id} value={s.id}>{s.class_label} {s.class_number}. {s.name}</SelectItem>)}
                </SelectContent>
              </Select>
              {previewStudentId && <span className="text-xs">Dashboard, Honors and Quizzes now show this student's screen.</span>}
            </div>
          </div>
        )}
      </header>
      <main className="student-play mx-auto max-w-7xl px-6 py-8"><Outlet /></main>
    </div>
  );
}
