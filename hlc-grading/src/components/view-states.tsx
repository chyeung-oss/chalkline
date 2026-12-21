import { Link } from "@tanstack/react-router";
import type { getView } from "@/lib/grading.functions";
import { StudentPortrait } from "@/components/student-portrait";
import { Empty, PageHeader } from "./portal";
import { useAppState } from "@/lib/app-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type ViewData = Awaited<ReturnType<typeof getView>>;
export type TeacherView = Extract<ViewData, { role: "teacher" }>;
export type StudentView = Extract<ViewData, { role: "student" }>;

export function NonDataState({ v }: { v: ViewData }) {
  if (v.role === "empty") return <Empty>No class selected. <Link to="/classes/new" className="font-medium text-primary underline">Add a class</Link> to begin.</Empty>;
  if (v.role === "none") return <Empty>No class record found for student number <b>{v.studentNumber || "—"}</b>. Ask your teacher to check the class roster.</Empty>;
  return null;
}

/** Greeting row under the grading bar. The signed-in student's picture is the far-right item. */
export function StudentWelcome({ v }: { v: StudentView }) {
  const { role } = useAppState();
  return (
    <div data-guide="welcome">
      <PageHeader
        title={`Welcome back ${v.me.name}`}
        subtitle={`${v.me.class_label}, no. ${v.me.class_number}, ${v.cls.name} ${v.cls.term}`}
        actions={<><StudentClassPicker v={v} />{role === "student" && <StudentPortrait />}</>}
      />
    </div>
  );
}

export function StudentClassPicker({ v }: { v: StudentView }) {
  const { role, setClassId } = useAppState();
  if (role === "teacher" || v.classes.length < 2) return null;
  return (
    <Select value={v.cls.id} onValueChange={setClassId}>
      <SelectTrigger className="h-11 w-44" aria-label="Class"><SelectValue /></SelectTrigger>
      <SelectContent>{v.classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}
