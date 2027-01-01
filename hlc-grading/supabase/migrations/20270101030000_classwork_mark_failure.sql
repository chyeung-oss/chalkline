-- Keep a marking failure on the answer so the student and the teacher can see why it is not marked.
-- Existing scores are not changed.

create or replace function public.record_classwork_mark_failure(p_answer_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'Could not save that marking failure.';
  end if;
  if not public.is_teacher() and public.caller_student_number() is distinct from 'math' then
    raise exception 'Could not save that marking failure.';
  end if;
  if public.caller_student_number() = 'math' and not exists (
    select 1
    from public.classwork_answers a
    join public.classwork_attempts t on t.id = a.attempt_id
    join public.students s on s.id = t.student_id
    where a.id = p_answer_id
      and lower(s.student_number) = 'math'
  ) then
    raise exception 'Could not save that marking failure.';
  end if;
  perform set_config('classwork.ai_mark', '1', true);
  update public.classwork_answers
    set mark_note = trim(p_note)
    where id = p_answer_id
      and mark is null
      and (marked_by is distinct from 'teacher');
end;
$$;

create or replace function public.record_classwork_attempt_mark_failure(p_attempt_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'Could not save that marking failure.';
  end if;
  if not public.is_teacher() and public.caller_student_number() is distinct from 'math' then
    raise exception 'Could not save that marking failure.';
  end if;
  if public.caller_student_number() = 'math' and not exists (
    select 1
    from public.classwork_attempts t
    join public.students s on s.id = t.student_id
    where t.id = p_attempt_id
      and lower(s.student_number) = 'math'
  ) then
    raise exception 'Could not save that marking failure.';
  end if;
  perform set_config('classwork.ai_mark', '1', true);
  update public.classwork_answers
    set mark_note = trim(p_note)
    where attempt_id = p_attempt_id
      and mark is null
      and (marked_by is distinct from 'teacher');
end;
$$;

revoke all on function public.record_classwork_mark_failure(uuid, text) from public;
revoke all on function public.record_classwork_mark_failure(uuid, text) from anon;
grant execute on function public.record_classwork_mark_failure(uuid, text) to authenticated;

revoke all on function public.record_classwork_attempt_mark_failure(uuid, text) from public;
revoke all on function public.record_classwork_attempt_mark_failure(uuid, text) from anon;
grant execute on function public.record_classwork_attempt_mark_failure(uuid, text) to authenticated;
