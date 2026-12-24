-- Record when a student uses the site. Scores are not changed.
-- A student can read only their own roster row, so other students' last-online times stay hidden.

alter table public.students
  add column if not exists last_seen_at timestamptz;

create or replace function public.touch_last_seen()
returns timestamptz
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_number text;
  v_seen timestamptz;
begin
  if auth.uid() is null then
    return null;
  end if;

  -- A teacher preview is not a student visit.
  if public.is_teacher() then
    return null;
  end if;

  v_number := public.caller_student_number();
  if v_number is null or v_number = '' then
    return null;
  end if;

  update public.students
    set last_seen_at = now()
    where lower(student_number) = lower(v_number)
    returning last_seen_at into v_seen;

  return v_seen;
end;
$$;

revoke all on function public.touch_last_seen() from public;
revoke all on function public.touch_last_seen() from anon;
grant execute on function public.touch_last_seen() to authenticated;
