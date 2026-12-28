-- Teacher student-view preview needs the same icons the student sees.
-- Students still read only their own full portrait, plus listed 32px board pictures.
-- Scores are not changed.

drop policy if exists portraits_teacher_select on public.portraits;
create policy portraits_teacher_select
  on public.portraits for select to authenticated
  using (public.is_teacher());

drop policy if exists portraits_object_teacher_select on storage.objects;
create policy portraits_object_teacher_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'portraits'
    and public.is_teacher()
  );
