-- Staff job details and department sections: job title, section/unit, level (intern … consultant) and speciality on staff;
-- the list of sections on each department. Only adds columns; nothing is removed or changed.
alter table public.staff add column if not exists job_title text;
alter table public.staff add column if not exists department text;
alter table public.staff add column if not exists section text;
alter table public.staff add column if not exists staff_level text;
alter table public.staff add column if not exists speciality text;
alter table public.staff add column if not exists role_category text;
alter table public.departments add column if not exists sections text[] not null default '{}';
create index if not exists staff_department_section on public.staff(hospital_id, lower(department), lower(section));
notify pgrst, 'reload schema';
