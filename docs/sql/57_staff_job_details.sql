-- =============================================================================
-- RemedacareHMS - STAFF JOB TITLES, LEVELS (INTERNS) AND DEPARTMENT SECTIONS
-- Same as supabase/migrations/20270105000000_staff_job_details.sql.
-- Paste the whole file into SQL Editor, Run. The result must say OK.
-- Only adds columns. Safe to run again.
-- =============================================================================
begin;

do $$ begin
  if to_regclass('public.staff') is null or to_regclass('public.departments') is null then
    raise exception 'This is not the RemedacareHMS database. Nothing was changed.';
  end if;
end $$;

alter table public.staff add column if not exists job_title text;
alter table public.staff add column if not exists department text;
alter table public.staff add column if not exists section text;
alter table public.staff add column if not exists staff_level text;
alter table public.staff add column if not exists speciality text;
alter table public.staff add column if not exists role_category text;
alter table public.departments add column if not exists sections text[] not null default '{}';
create index if not exists staff_department_section on public.staff(hospital_id, lower(department), lower(section));

commit;
notify pgrst, 'reload schema';

select case
  when (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'staff'
          and column_name in ('job_title', 'department', 'section', 'staff_level', 'speciality', 'role_category')) = 6
   and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'departments' and column_name = 'sections')
  then 'OK - staff job titles, levels and department sections are ready'
  else 'PROBLEM - some columns are missing; send this result to support' end as result;
