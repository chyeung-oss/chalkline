-- Defense for student sessions. Scores are not changed.
-- A student reads only their own score rows. Listed boards may show a 32px portrait, not the private full file.

drop policy if exists corrections_self_update on public.corrections;

drop policy if exists portraits_object_listed_select on storage.objects;
drop policy if exists portraits_object_select on storage.objects;
drop policy if exists portraits_object_insert on storage.objects;
drop policy if exists portraits_object_update on storage.objects;
drop policy if exists portraits_object_thumb_select on storage.objects;

create policy portraits_object_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'portraits'
    and (
      name = (select public.caller_student_number()) || '/portrait.jpg'
      or name = (select public.caller_student_number()) || '/portrait-32.jpg'
    )
  );

create policy portraits_object_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'portraits'
    and (
      name = (select public.caller_student_number()) || '/portrait.jpg'
      or name = (select public.caller_student_number()) || '/portrait-32.jpg'
    )
  );

create policy portraits_object_update
  on storage.objects for update to authenticated
  using (
    bucket_id = 'portraits'
    and (
      name = (select public.caller_student_number()) || '/portrait.jpg'
      or name = (select public.caller_student_number()) || '/portrait-32.jpg'
    )
  )
  with check (
    bucket_id = 'portraits'
    and (
      name = (select public.caller_student_number()) || '/portrait.jpg'
      or name = (select public.caller_student_number()) || '/portrait-32.jpg'
    )
  );

create policy portraits_object_thumb_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'portraits'
    and name = split_part(name, '/', 1) || '/portrait-32.jpg'
    and public.portrait_on_listed_board(split_part(name, '/', 1))
  );

revoke truncate on public.corrections from authenticated;
revoke truncate on public.portraits from authenticated;

create or replace function public.paper_stats(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_stats jsonb;
begin
  if auth.uid() is null then
    return null;
  end if;

  if not public.is_teacher() then
    if not exists (
      select 1 from public.students s
      where s.class_id = p_class_id
        and lower(s.student_number) = public.caller_student_number()
    ) then
      return null;
    end if;
  end if;

  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.given_on nulls last, x.position), '[]'::jsonb)
  into v_stats
  from (
    select
      a.given_on,
      a.position,
      a.id as "assessmentId",
      case when c.n > 0 then c.mean else null end as mean,
      case when c.n > 0 then c.sd else null end as sd,
      coalesce(c.n, 0) as n,
      coalesce(c.fail, 0) as fail,
      coalesce(ab.n, 0) as absent
    from public.assessments a
    left join lateral (
      select
        count(p.pct)::int as n,
        avg(p.pct) as mean,
        stddev_pop(p.pct) as sd,
        count(p.pct) filter (where p.pct < 50)::int as fail
      from (
        select case
          when a.kind = 'HW' then case sc.grade
            when 'A' then 100::float8 when 'A-' then 90 when 'B+' then 80
            when 'B' then 70 when 'B-' then 60 when 'C+' then 50
            when 'C' then 40 when 'C-' then 30 when 'D' then 20 when 'F' then 0
          end
          when sc.score is not null and a.total is not null and a.total > 0
            then (sc.score::float8 / a.total::float8) * 100
        end as pct
        from public.scores sc
        where sc.assessment_id = a.id and sc.absent = false and sc.student_id in (select id from public.students where practice = false)
      ) p
    ) c on true
    left join lateral (
      select count(*)::int as n
      from public.scores sc
      where sc.assessment_id = a.id and sc.absent = true and sc.student_id in (select id from public.students where practice = false)
    ) ab on true
    where a.class_id = p_class_id
      and (
        a.kind in ('HW', 'SQ', 'CQ', 'TERM', 'MOCK', 'FINAL1', 'FINAL2')
        or (public.is_teacher() and a.kind = 'DAILY')
      )
  ) x;

  return v_stats;
end;
$$;
