-- =============================================================================
-- RemedacareHMS - FIX: DRUG STOCK IN WARDS AND DEPARTMENTS SHOWS NOTHING
-- Generated from supabase/migrations/20270106000000_stock_read_access.sql - do not edit by hand.
-- Run after docs/sql/56_department_stock.sql. Paste the whole file into SQL Editor, Run. The result must say OK.
-- One transaction: if anything fails, nothing changes. Safe to run again.
-- =============================================================================

begin;

do $$ begin
  if to_regclass('public.stock_locations') is null then
    raise exception 'Run docs/sql/56_department_stock.sql first. Nothing was changed.';
  end if;
end $$;
-- Drug stock could not be read by anyone: the stock_locations read policy called pay_access_level(), which
-- logged-in users may not execute, so every select failed ("permission denied for function"). One reading rule
-- for all drug stock, run as definer: clinical staff, pharmacy staff, admin and managers see every place.

create or replace function public.stock_can_see(p_hospital uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.stock_can_access(p_hospital) or public.pharm_is_staff(p_hospital)
      or coalesce(public.pay_access_level(p_hospital, auth.uid()) in ('manage', 'admin'), false)
      or coalesce((select c.member and c.canonical = 'admin' from public.pay_user_context(p_hospital, auth.uid()) c), false)
$$;
revoke execute on function public.stock_can_see(uuid) from public, anon;
grant execute on function public.stock_can_see(uuid) to authenticated, service_role;

drop policy if exists stock_locations_read on public.stock_locations;
create policy stock_locations_read on public.stock_locations for select to authenticated using (public.stock_can_see(hospital_id));
drop policy if exists ward_stock_batches_read on public.ward_stock_batches;
create policy ward_stock_batches_read on public.ward_stock_batches for select to authenticated using (public.stock_can_see(hospital_id));
drop policy if exists ward_stock_read on public.ward_stock;
create policy ward_stock_read on public.ward_stock for select to authenticated using (public.stock_can_see(hospital_id));
drop policy if exists ward_topup_clinical on public.ward_topup_requests;
create policy ward_topup_clinical on public.ward_topup_requests for select to authenticated using (public.stock_can_see(hospital_id));
drop policy if exists ward_stock_moves_read on public.ward_stock_moves;
create policy ward_stock_moves_read on public.ward_stock_moves for select to authenticated using (public.stock_can_see(hospital_id));
drop policy if exists cd_register_read on public.cd_register;
create policy cd_register_read on public.cd_register for select to authenticated using (public.stock_can_see(hospital_id));

commit;

select 'drug stock readable by clinical, pharmacy and admin' as check_name,
       case when exists (select 1 from pg_policies where tablename = 'stock_locations' and policyname = 'stock_locations_read' and qual like '%stock_can_see%') then 'OK' else 'PROBLEM' end as result;
