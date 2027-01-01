import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { addClassStudents, createClass, deleteClass, getPrintMarks, getRoster, listClasses, removeClassStudent } from "@/lib/grading.functions";
import { marksWorkbook, type MarkPart } from "@/lib/marks-workbook";
import { formLevel, parseRoster } from "@/lib/scoring";
import { useAppState } from "@/lib/app-state";
import { PageHeader, Section, tableCls } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/classes/new")({
  beforeLoad: ({ context }) => {
    if (context.role !== "teacher") throw redirect({ to: "/dashboard" });
  },
  head: () => ({ meta: [{ title: "Class Management, HLC Grading Portal" }, { name: "description", content: "Add a class, edit or delete a class, or print marks for the classes you select." }] }),
  component: NewClassPage,
});

export function NewClassPage() {
  const [name, setName] = useState("");
  const [term, setTerm] = useState<"T1" | "T2">("T1");
  const [roster, setRoster] = useState("");
  const [paper2, setPaper2] = useState(true);
  const junior = formLevel(name) === 1 || formLevel(name) === 2;
  const { setClassId } = useAppState();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const fn = useServerFn(createClass);
  const preview = useMemo(() => parseRoster(roster), [roster]);
  const m = useMutation({
    mutationFn: () => fn({ data: { name, term, roster, paper2: junior ? false : paper2 } }),
    onSuccess: async (r) => {
      if (!r.ok) { toast.error(r.error); return; }
      toast.success(`Created ${name.toUpperCase()} ${term} with ${r.count} students`);
      await qc.invalidateQueries({ queryKey: ["classes"] });
      setClassId(r.id);
      navigate({ to: "/entry" });
    },
    onError: () => toast.error("Could not create the class"),
  });

  return (
    <div className="page-open space-y-6">
      <PageHeader title="Class Management" subtitle="Add a class, edit or delete a class, or print marks for the classes you select." />
      <YourClasses />
      <PrintMarks />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Class details">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
            <div className="flex gap-4">
              <div className="flex-1 space-y-1.5"><Label htmlFor="cname">Class name</Label><Input id="cname" placeholder="S1M1" required value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div className="w-32 space-y-1.5"><Label>Term</Label>
                <Select value={term} onValueChange={(v) => setTerm(v as "T1" | "T2")}><SelectTrigger aria-label="Term"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="T1">T1</SelectItem><SelectItem value="T2">T2</SelectItem></SelectContent></Select>
              </div>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Does this class need Paper 2?</legend>
              {junior ? (
                <p className="text-sm text-muted-foreground">S1 and S2 do not have Paper 2. The final is Paper 1 only.</p>
              ) : (
                <div className="flex flex-col gap-2 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" name="paper2" checked={paper2} onChange={() => setPaper2(true)} /> Yes. When both papers are filled, Paper 1 is 65% and Paper 2 is 35%. A blank Paper 2 leaves Paper 1 at 100%.</label>
                  <label className="flex items-center gap-2"><input type="radio" name="paper2" checked={!paper2} onChange={() => setPaper2(false)} /> No. The final is Paper 1 only.</label>
                </div>
              )}
            </fieldset>
            <div className="space-y-1.5">
              <Label htmlFor="roster">Roster</Label>
              <Textarea id="roster" rows={14} className="font-mono text-sm" value={roster} onChange={(e) => setRoster(e.target.value)}
                placeholder="HLC123456 1A1 Chan Tai Man (Tom)" />
              <p className="text-xs text-muted-foreground">One student per line. For example, HLC123456 1A1 Chan Tai Man (Tom). The student signs in with that HLC number at hlc.edu.hk.</p>
            </div>
            <Button type="submit" disabled={m.isPending || !name.trim() || preview.rows.length === 0 || preview.errors.length > 0}>
              {m.isPending ? "Creating…" : `Create ${name ? `${name.toUpperCase()} ${term}` : "class"}`}
            </Button>
          </form>
        </Section>
        <Section title="Roster preview" note={`${preview.rows.length} students`}>
          {preview.errors.length > 0 && <div className="mb-3 rounded-md bg-warning-soft p-3 text-sm">Can't read: {preview.errors.slice(0, 3).join("; ")}</div>}
          {preview.rows.length === 0 ? <p className="text-sm text-muted-foreground">The students you paste will show up here before you create the class.</p> : (
            <div className="overflow-x-auto">
              <table className={tableCls}>
                <thead><tr><th>No.</th><th>Student no.</th><th>Class</th><th>Name</th></tr></thead>
                <tbody>{preview.rows.map((r, i) => <tr key={i}><td>{r.class_number}</td><td>{r.student_number}</td><td>{r.class_label}</td><td>{r.name}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

function YourClasses() {
  const listFn = useServerFn(listClasses);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => listFn() });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const editing = classes.data?.find((item) => item.id === editingId) ?? null;
  const deleting = classes.data?.find((item) => item.id === deletingId) ?? null;

  return (
    <Section title="Your classes" note="Edit a class to add or remove students. Delete removes the class completely.">
      {classes.isPending ? <p className="text-sm text-muted-foreground">Loading classes…</p> : !classes.data?.length ? <p className="text-sm text-muted-foreground">No class yet.</p> : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {classes.data.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2">
                <span className="font-medium">{item.label}</span>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => { setDeletingId(null); setEditingId(item.id); }}>Edit class</Button>
                  <Button type="button" variant="destructive" size="sm" onClick={() => { setEditingId(null); setDeletingId(item.id); }}>Delete class</Button>
                </div>
              </li>
            ))}
          </ul>
          {editing && <EditClassPanel key={editing.id} classId={editing.id} label={editing.label} onClose={() => setEditingId(null)} />}
          {deleting && <DeleteClassPanel key={deleting.id} classId={deleting.id} label={deleting.label} onClose={() => setDeletingId(null)} />}
        </div>
      )}
    </Section>
  );
}

function EditClassPanel({ classId, label, onClose }: { classId: string; label: string; onClose: () => void }) {
  const qc = useQueryClient();
  const rosterFn = useServerFn(getRoster);
  const addFn = useServerFn(addClassStudents);
  const removeFn = useServerFn(removeClassStudent);
  const roster = useQuery({ queryKey: ["roster", classId], queryFn: () => rosterFn({ data: { classId } }) });
  const [addText, setAddText] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removeName, setRemoveName] = useState("");
  const preview = useMemo(() => parseRoster(addText), [addText]);
  const removing = roster.data?.find((student) => student.id === removingId) ?? null;

  const add = useMutation({
    mutationFn: () => addFn({ data: { classId, roster: addText } }),
    onSuccess: async (result) => {
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(result.count === 1 ? "Added 1 student." : `Added ${result.count} students.`);
      setAddText("");
      await qc.invalidateQueries({ queryKey: ["roster", classId] });
      await qc.invalidateQueries({ queryKey: ["sheet", classId] });
      await qc.invalidateQueries({ queryKey: ["view"] });
    },
    onError: () => toast.error("Could not add the students"),
  });
  const remove = useMutation({
    mutationFn: () => removeFn({ data: { classId, studentId: removing!.id, confirmName: removeName.trim() } }),
    onSuccess: async (result) => {
      toast.success(`Removed ${result.name}`);
      setRemovingId(null);
      setRemoveName("");
      await qc.invalidateQueries({ queryKey: ["roster", classId] });
      await qc.invalidateQueries({ queryKey: ["sheet", classId] });
      await qc.invalidateQueries({ queryKey: ["view"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not remove the student"),
  });

  return (
    <div className="space-y-4 rounded-md border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold">Edit {label}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Close</Button>
      </div>
      {roster.isPending ? <p className="text-sm text-muted-foreground">Loading students…</p> : !roster.data?.length ? <p className="text-sm text-muted-foreground">This class has no students.</p> : (
        <div className="overflow-x-auto">
          <table className={tableCls}>
            <thead><tr><th>No.</th><th>Student no.</th><th>Class</th><th>Name</th><th></th></tr></thead>
            <tbody>
              {roster.data.map((student) => (
                <tr key={student.id}>
                  <td>{student.class_number}</td>
                  <td>{student.student_number}</td>
                  <td>{student.class_label}</td>
                  <td>{student.name}</td>
                  <td className="text-right">
                    <Button type="button" variant="outline" size="sm" onClick={() => { setRemovingId(student.id); setRemoveName(""); }}>Remove</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {removing && (
        <div className="max-w-md space-y-2 rounded-md border bg-card p-3">
          <p className="text-sm">This removes {removing.name} and their scores from {label}. Type the student name to confirm.</p>
          <Label htmlFor="remove-student-name" className="text-sm">Student name</Label>
          <Input id="remove-student-name" value={removeName} autoComplete="off" onChange={(e) => setRemoveName(e.target.value)} placeholder={removing.name} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="destructive" size="sm" disabled={remove.isPending || removeName.trim() !== removing.name.trim()} onClick={() => remove.mutate()}>Remove student</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => { setRemovingId(null); setRemoveName(""); }}>Cancel</Button>
          </div>
        </div>
      )}
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <Label htmlFor="add-roster">Add students</Label>
        <Textarea id="add-roster" rows={6} className="font-mono text-sm" value={addText} onChange={(e) => setAddText(e.target.value)} placeholder="HLC123456 1A1 Chan Tai Man (Tom)" />
        <p className="text-xs text-muted-foreground">One student per line. The same roster format as creating a class.</p>
        {preview.errors.length > 0 && <div className="rounded-md bg-warning-soft p-3 text-sm">Can't read: {preview.errors.slice(0, 3).join("; ")}</div>}
        <Button type="submit" disabled={add.isPending || preview.rows.length === 0 || preview.errors.length > 0}>{add.isPending ? "Adding…" : "Add students"}</Button>
      </form>
    </div>
  );
}

function DeleteClassPanel({ classId, label, onClose }: { classId: string; label: string; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { classId: selectedId, setClassId } = useAppState();
  const deleteFn = useServerFn(deleteClass);
  const [deleteName, setDeleteName] = useState("");
  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { classId, confirmName: deleteName.trim() } }),
    onSuccess: async (result) => {
      toast.success(`Deleted ${result.label}`);
      if (selectedId === classId) setClassId(null);
      await qc.invalidateQueries({ queryKey: ["classes"] });
      await qc.invalidateQueries({ queryKey: ["sheet", classId] });
      await qc.invalidateQueries({ queryKey: ["view"] });
      onClose();
      if (selectedId === classId) navigate({ to: "/classes/new" });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not delete the class"),
  });

  return (
    <div className="max-w-md space-y-2 rounded-md border bg-card p-4">
      <p className="text-sm">This removes {label} completely, including its students, papers, and scores. Type the class name to confirm.</p>
      <Label htmlFor="delete-class-name" className="text-sm">Class name</Label>
      <Input id="delete-class-name" value={deleteName} autoComplete="off" onChange={(e) => setDeleteName(e.target.value)} placeholder={label} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="destructive" size="sm" disabled={remove.isPending || deleteName.trim() !== label} onClick={() => remove.mutate()}>Delete class</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
      </div>
    </div>
  );
}

function PrintMarks() {
  const listFn = useServerFn(listClasses);
  const printFn = useServerFn(getPrintMarks);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => listFn() });
  const [picked, setPicked] = useState<string[]>([]);
  const [parts, setParts] = useState<Record<MarkPart, boolean>>({ A1: true, A2: true, A3: true });
  const [busy, setBusy] = useState(false);
  const chosen = (["A1", "A2", "A3"] as const).filter((part) => parts[part]);
  function toggleClass(id: string, on: boolean) {
    setPicked((current) => on ? [...new Set([...current, id])] : current.filter((item) => item !== id));
  }
  async function download() {
    if (picked.length === 0 || chosen.length === 0) return;
    setBusy(true);
    try {
      const pack = await printFn({ data: { classIds: picked } });
      const bytes = marksWorkbook(pack, chosen);
      const url = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "marks.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not print marks");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title="Print marks" note="One Excel file. Each class gets two sheets, such as S4A T1 and S4A T1 scores.">
      {classes.isPending ? <p className="text-sm text-muted-foreground">Loading classes…</p> : !classes.data?.length ? <p className="text-sm text-muted-foreground">No class yet.</p> : (
        <div className="space-y-4">
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {classes.data.map((item) => (
              <li key={item.id}>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <Checkbox checked={picked.includes(item.id)} onCheckedChange={(on) => toggleClass(item.id, on === true)} aria-label={item.label} />
                  {item.label}
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-4">
            {(["A1", "A2", "A3"] as const).map((part) => (
              <label key={part} className="flex items-center gap-2 text-sm">
                <Checkbox checked={parts[part]} onCheckedChange={(on) => setParts((current) => ({ ...current, [part]: on === true }))} aria-label={`Include ${part}`} />
                {part}
              </label>
            ))}
            <Button type="button" onClick={() => void download()} disabled={busy || picked.length === 0 || chosen.length === 0}>{busy ? "Preparing…" : "Print marks"}</Button>
          </div>
        </div>
      )}
    </Section>
  );
}
