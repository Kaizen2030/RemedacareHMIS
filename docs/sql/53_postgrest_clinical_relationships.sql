-- =============================================================================
-- RemedacareHMS - RESTORE API JOINS FOR PATIENTS AND VISITS (PHARMACY, WARDS, DIALYSIS, ICU, THEATRE, MATERNITY, HIV/TB AND MORE)
-- Generated from supabase/migrations/20270101000000_postgrest_clinical_relationships.sql - do not edit by hand.
-- Paste the whole file into SQL Editor, Run, choose "Run without RLS" if asked.
-- One transaction: if anything fails, nothing changes. Safe to run again.
-- =============================================================================

begin;

do $$ begin
  if to_regprocedure('public.clin_can_access(uuid)') is null then
    raise exception 'Run 08_hiv_tb_maternity.sql first. Nothing was changed.';
  end if;
end $$;
do $$
declare
  rel record;
  source_type oid;
  target_type oid;
begin
  for rel in
    select * from (values
      ('prescriptions', 'patient_id', 'patients', 'prescriptions_patient_id_api_fk'),
      ('prescriptions', 'visit_id', 'visits', 'prescriptions_visit_id_api_fk'),
      ('admissions', 'patient_id', 'patients', 'admissions_patient_id_api_fk'),
      ('micro_isolates', 'patient_id', 'patients', 'micro_isolates_patient_id_api_fk'),
      ('dialysis_patients', 'patient_id', 'patients', 'dialysis_patients_patient_id_api_fk'),
      ('dialysis_sessions', 'patient_id', 'patients', 'dialysis_sessions_patient_id_api_fk'),
      ('tdm_levels', 'patient_id', 'patients', 'tdm_levels_patient_id_api_fk'),
      ('ed_attendances', 'patient_id', 'patients', 'ed_attendances_patient_id_api_fk'),
      ('hiv_art', 'patient_id', 'patients', 'hiv_art_patient_id_api_fk'),
      ('tb_episodes', 'patient_id', 'patients', 'tb_episodes_patient_id_api_fk'),
      ('icu_admissions', 'patient_id', 'patients', 'icu_admissions_patient_id_api_fk'),
      ('anc_pregnancies', 'patient_id', 'patients', 'anc_pregnancies_patient_id_api_fk'),
      ('labour_admissions', 'patient_id', 'patients', 'labour_admissions_patient_id_api_fk'),
      ('pnc_visits', 'patient_id', 'patients', 'pnc_visits_patient_id_api_fk'),
      ('theatre_cases', 'patient_id', 'patients', 'theatre_cases_patient_id_api_fk'),
      ('patient_access_log', 'patient_id', 'patients', 'patient_access_log_patient_id_api_fk'),
      ('data_subject_requests', 'patient_id', 'patients', 'data_subject_requests_patient_id_api_fk'),
      ('record_files', 'patient_id', 'patients', 'record_files_patient_id_api_fk')
    ) as links(source_table, source_column, target_table, constraint_name)
  loop
    if to_regclass('public.' || rel.source_table) is null or to_regclass('public.' || rel.target_table) is null then
      continue;
    end if;

    select atttypid into source_type from pg_attribute
      where attrelid = to_regclass('public.' || rel.source_table) and attname = rel.source_column and attnum > 0 and not attisdropped;
    select atttypid into target_type from pg_attribute
      where attrelid = to_regclass('public.' || rel.target_table) and attname = 'id' and attnum > 0 and not attisdropped;

    if source_type is null or target_type is null or source_type <> target_type then
      continue;
    end if;

    if not exists (
      select 1 from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
      where c.contype = 'f'
        and c.conrelid = to_regclass('public.' || rel.source_table)
        and c.confrelid = to_regclass('public.' || rel.target_table)
        and a.attname = rel.source_column
    ) then
      execute format('alter table public.%I add constraint %I foreign key (%I) references public.%I(id) not valid',
        rel.source_table, rel.constraint_name, rel.source_column, rel.target_table);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

commit;

select 'PostgREST clinical relationships' as check_name, case when
      exists (select 1 from pg_constraint where conname = 'prescriptions_patient_id_api_fk' and contype = 'f') and
      exists (select 1 from pg_constraint where conname = 'prescriptions_visit_id_api_fk' and contype = 'f') and
      exists (select 1 from pg_constraint where conname = 'admissions_patient_id_api_fk' and contype = 'f') and
      exists (select 1 from pg_constraint where conname = 'micro_isolates_patient_id_api_fk' and contype = 'f')
      then 'OK' else 'PROBLEM: a relationship was skipped because a column or data type differs' end as result;
