-- Which pharmacy released a prescription: Main pharmacy, a ward pharmacy (ICU) or a department pharmacy (Emergency
-- pharmacy). Shown next to who released it, in Pharmacy and Prescriptions.
alter table public.prescriptions add column if not exists dispensed_from text;
create index if not exists prescriptions_dispensed_from on public.prescriptions(hospital_id, dispensed_from) where dispensed_from is not null;
