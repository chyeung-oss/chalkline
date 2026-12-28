-- Waiting class emails for a created paper, a first grade, or a later score change.
-- Students cannot read these rows. Practice students are not stored here.

create table if not exists public.grade_notices (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  notice_kind text not null check (notice_kind in ('created', 'graded', 'changed')),
  recipient text not null,
  student_name text not null,
  paper_title text not null,
  subject text not null,
  body text not null,
  status text not null default 'waiting' check (status in ('waiting', 'sent')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists grade_notices_waiting_class_idx
  on public.grade_notices (class_id, created_at)
  where status = 'waiting';

alter table public.grade_notices enable row level security;

drop policy if exists grade_notices_teacher_all on public.grade_notices;
create policy grade_notices_teacher_all on public.grade_notices
  for all
  using ((select public.is_teacher()))
  with check ((select public.is_teacher()));
