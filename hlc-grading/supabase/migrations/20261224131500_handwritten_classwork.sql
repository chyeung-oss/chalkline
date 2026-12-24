-- Handwritten classwork. Question images and written answers are stored beside the existing rows.
-- Existing scores are not changed.

alter table public.classwork_questions add column if not exists image text;
alter table public.classwork_answers add column if not exists ink text;

drop function if exists public.classwork_marking_rows(uuid);

create function public.classwork_marking_rows(p_attempt_id uuid)
returns table (
  answer_id uuid,
  question_id uuid,
  kind text,
  prompt text,
  choices jsonb,
  answer text,
  response text,
  marked_by text,
  image text,
  ink text
)
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.is_teacher() and not exists (
    select 1
    from public.classwork_attempts t
    join public.students s on s.id = t.student_id
    where t.id = p_attempt_id
      and public.caller_student_number() = 'math'
      and lower(s.student_number) = 'math'
  ) then
    raise exception 'Could not mark that classwork.';
  end if;

  return query
  select
    a.id,
    q.id,
    q.kind,
    q.prompt,
    q.choices,
    k.answer,
    a.response,
    a.marked_by,
    q.image,
    a.ink
  from public.classwork_attempts t
  join public.classwork_questions q on q.set_id = t.set_id
  join public.classwork_keys k on k.question_id = q.id
  left join public.classwork_answers a on a.attempt_id = t.id and a.question_id = q.id
  where t.id = p_attempt_id
  order by q.position;
end;
$$;

revoke all on function public.classwork_marking_rows(uuid) from public;
revoke all on function public.classwork_marking_rows(uuid) from anon;
grant execute on function public.classwork_marking_rows(uuid) to authenticated;
