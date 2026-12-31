-- =============================================================================
-- RemedacareHMS - WHICH PHARMACY DISPENSED EACH PRESCRIPTION
-- Same as supabase/migrations/20270107000000_dispensed_from.sql.
-- Paste the whole file into SQL Editor, Run. The result must say OK. Only adds a column. Safe to run again.
-- =============================================================================
begin;
alter table public.prescriptions add column if not exists dispensed_from text;
create index if not exists prescriptions_dispensed_from on public.prescriptions(hospital_id, dispensed_from) where dispensed_from is not null;
commit;
notify pgrst, 'reload schema';

select case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'prescriptions' and column_name = 'dispensed_from')
  then 'OK - prescriptions now record which pharmacy dispensed them' else 'PROBLEM - column missing' end as result;
