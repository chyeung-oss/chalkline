import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { createClass } from "@/lib/grading.functions";
import { parseRoster } from "@/lib/scoring";
import { useAppState } from "@/lib/app-state";
import { PageHeader, Section, tableCls } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/classes/new")({
  beforeLoad: ({ context }) => {
    if (context.role !== "teacher") throw redirect({ to: "/dashboard" });
  },
  head: () => ({ meta: [{ title: "Add class · HLC Grading Portal" }, { name: "description", content: "Create a class for a term and paste its roster." }] }),
  component: NewClassPage,
});

function NewClassPage() {
  const [name, setName] = useState("");
  const [term, setTerm] = useState<"T1" | "T2">("T1");
  const [roster, setRoster] = useState("");
  const { setClassId } = useAppState();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const fn = useServerFn(createClass);
  const preview = useMemo(() => parseRoster(roster), [roster]);
  const m = useMutation({
    mutationFn: () => fn({ data: { name, term, roster } }),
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
    <div>
      <PageHeader title="Add class" subtitle="Paste the roster, check the preview, then create the class. It starts with homework, quizzes, daily performance, the term test, mock, and both final papers." />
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
            <div className="space-y-1.5">
              <Label htmlFor="roster">Roster</Label>
              <Textarea id="roster" rows={14} className="font-mono text-sm" value={roster} onChange={(e) => setRoster(e.target.value)}
                placeholder={"Student number, Class, Class number, Name\n230101\t1M1\t1\tCHAN Tai Man\n230102\t1M1\t2\tLEE Siu Ming"} />
              <p className="text-xs text-muted-foreground">One student per line. Paste from a spreadsheet (tabs) or use commas. The student signs in with studentnumber@hlc.edu.hk.</p>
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
