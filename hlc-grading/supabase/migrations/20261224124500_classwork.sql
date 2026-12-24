-- Classwork for a lesson. Existing scores are not changed.
-- Real students cannot read these tables. The Math tester may do the work for a preview.

create table if not exists public.classwork_sets (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.classwork_questions (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.classwork_sets(id) on delete cascade,
  position integer not null,
  kind text not null check (kind in ('mc', 'short', 'long')),
  prompt text not null,
  choices jsonb,
  unique (set_id, position)
);

create table if not exists public.classwork_keys (
  question_id uuid primary key references public.classwork_questions(id) on delete cascade,
  answer text not null
);

create table if not exists public.classwork_attempts (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.classwork_sets(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  opened_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique (set_id, student_id)
);

create table if not exists public.classwork_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.classwork_attempts(id) on delete cascade,
  question_id uuid not null references public.classwork_questions(id) on delete cascade,
  response text not null default '',
  mark text check (mark in ('right', 'wrong', 'partial')),
  mark_note text,
  marked_by text check (marked_by in ('ai', 'teacher')),
  marked_at timestamptz,
  unique (attempt_id, question_id)
);

alter table public.classwork_sets enable row level security;
alter table public.classwork_questions enable row level security;
alter table public.classwork_keys enable row level security;
alter table public.classwork_attempts enable row level security;
alter table public.classwork_answers enable row level security;

drop policy if exists classwork_sets_teacher_all on public.classwork_sets;
create policy classwork_sets_teacher_all on public.classwork_sets
  for all using (public.is_teacher()) with check (public.is_teacher());

drop policy if exists classwork_questions_teacher_all on public.classwork_questions;
create policy classwork_questions_teacher_all on public.classwork_questions
  for all using (public.is_teacher()) with check (public.is_teacher());

drop policy if exists classwork_keys_teacher_all on public.classwork_keys;
create policy classwork_keys_teacher_all on public.classwork_keys
  for all using (public.is_teacher()) with check (public.is_teacher());

drop policy if exists classwork_attempts_teacher_all on public.classwork_attempts;
create policy classwork_attempts_teacher_all on public.classwork_attempts
  for all using (public.is_teacher()) with check (public.is_teacher());

drop policy if exists classwork_answers_teacher_all on public.classwork_answers;
create policy classwork_answers_teacher_all on public.classwork_answers
  for all using (public.is_teacher()) with check (public.is_teacher());

drop policy if exists classwork_sets_math_select on public.classwork_sets;
create policy classwork_sets_math_select on public.classwork_sets
  for select using (
    public.caller_student_number() = 'math'
    and exists (
      select 1 from public.students s
      where s.class_id = classwork_sets.class_id
        and lower(s.student_number) = 'math'
    )
  );

drop policy if exists classwork_questions_math_select on public.classwork_questions;
create policy classwork_questions_math_select on public.classwork_questions
  for select using (
    public.caller_student_number() = 'math'
    and exists (
      select 1
      from public.classwork_sets w
      join public.students s on s.class_id = w.class_id
      where w.id = classwork_questions.set_id
        and lower(s.student_number) = 'math'
    )
  );

drop policy if exists classwork_attempts_math_own on public.classwork_attempts;
create policy classwork_attempts_math_own on public.classwork_attempts
  for all using (
    public.caller_student_number() = 'math'
    and exists (
      select 1 from public.students s
      where s.id = classwork_attempts.student_id
        and lower(s.student_number) = 'math'
    )
  ) with check (
    public.caller_student_number() = 'math'
    and exists (
      select 1 from public.students s
      where s.id = classwork_attempts.student_id
        and lower(s.student_number) = 'math'
    )
  );

drop policy if exists classwork_answers_math_own on public.classwork_answers;
create policy classwork_answers_math_own on public.classwork_answers
  for all using (
    public.caller_student_number() = 'math'
    and exists (
      select 1
      from public.classwork_attempts a
      join public.students s on s.id = a.student_id
      where a.id = classwork_answers.attempt_id
        and lower(s.student_number) = 'math'
    )
  ) with check (
    public.caller_student_number() = 'math'
    and exists (
      select 1
      from public.classwork_attempts a
      join public.students s on s.id = a.student_id
      where a.id = classwork_answers.attempt_id
        and lower(s.student_number) = 'math'
    )
  );

create or replace function public.classwork_answers_guard()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if public.is_teacher() or current_setting('classwork.ai_mark', true) = '1' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.mark := null;
    new.mark_note := null;
    new.marked_by := null;
    new.marked_at := null;
    return new;
  end if;
  new.mark := old.mark;
  new.mark_note := old.mark_note;
  new.marked_by := old.marked_by;
  new.marked_at := old.marked_at;
  return new;
end;
$$;

drop trigger if exists classwork_answers_guard on public.classwork_answers;
create trigger classwork_answers_guard
  before insert or update on public.classwork_answers
  for each row execute procedure public.classwork_answers_guard();

create or replace function public.apply_classwork_ai_mark(p_answer_id uuid, p_mark text, p_note text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if p_mark not in ('right', 'wrong', 'partial') then
    raise exception 'Could not save that mark.';
  end if;
  if not public.is_teacher() and public.caller_student_number() is distinct from 'math' then
    raise exception 'Could not save that mark.';
  end if;
  if public.caller_student_number() = 'math' and not exists (
    select 1
    from public.classwork_answers a
    join public.classwork_attempts t on t.id = a.attempt_id
    join public.students s on s.id = t.student_id
    where a.id = p_answer_id
      and lower(s.student_number) = 'math'
  ) then
    raise exception 'Could not save that mark.';
  end if;
  perform set_config('classwork.ai_mark', '1', true);
  update public.classwork_answers
    set mark = p_mark,
        mark_note = p_note,
        marked_by = 'ai',
        marked_at = now()
    where id = p_answer_id
      and (marked_by is distinct from 'teacher');
end;
$$;

revoke all on function public.apply_classwork_ai_mark(uuid, text, text) from public;
revoke all on function public.apply_classwork_ai_mark(uuid, text, text) from anon;
grant execute on function public.apply_classwork_ai_mark(uuid, text, text) to authenticated;

grant select, insert, update, delete on public.classwork_sets to authenticated;
grant select, insert, update, delete on public.classwork_questions to authenticated;
grant select, insert, update, delete on public.classwork_keys to authenticated;
grant select, insert, update, delete on public.classwork_attempts to authenticated;
grant select, insert, update, delete on public.classwork_answers to authenticated;
