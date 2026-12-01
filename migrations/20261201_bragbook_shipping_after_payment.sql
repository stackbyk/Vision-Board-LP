-- Apply after 20261201_bragbook_orders.sql, before deploying the slimmer checkout.
begin;
alter table public.bragbook_orders
  alter column address_line1 drop not null,
  alter column address_line2 drop not null,
  alter column city drop not null,
  alter column state drop not null,
  alter column pincode drop not null;
alter table public.bragbook_orders
  add column address_missing boolean generated always as (
    address_line1 is null or btrim(address_line1) = '' or
    city is null or btrim(city) = '' or
    state is null or btrim(state) = '' or pincode is null
  ) stored;
comment on column public.bragbook_orders.address_missing is
  'Follow up on status = paid AND address_missing = true. Recalculated when shipping details are saved.';
-- Existing RLS and service-role-only privileges are preserved.
commit;
