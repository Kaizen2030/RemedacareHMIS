-- Restore PostgREST relationships used by nested patients(...) / visits(...) selects.
-- NOT VALID preserves existing rows while making the relationships available to the API.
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
      ('micro_isolates', 'patient_id', 'patients', 'micro_isolates_patient_id_api_fk')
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
