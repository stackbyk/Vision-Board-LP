-- Server-only Brag Book purchases. Existing workshop tables are unchanged.
begin;
create table public.bragbook_orders (
  id uuid primary key,
  created_at timestamptz not null default now(),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  product_id text not null check (product_id = 'brag-book'),
  quantity integer not null check (quantity between 1 and 10),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  customer_name text not null,
  email text not null,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  address_line1 text not null,
  address_line2 text,
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  event_id text not null unique check (length(event_id) between 1 and 128),
  fbp text, fbc text, client_ip text, client_user_agent text, event_source_url text,
  utm_source text, utm_medium text, utm_campaign text, utm_content text,
  capi_sent boolean not null default false,
  capi_claim_token uuid,
  capi_claimed_at timestamptz,
  check (status <> 'paid' or (razorpay_order_id is not null and razorpay_payment_id is not null))
);
comment on column public.bragbook_orders.amount is 'Server-calculated order total in INR rupees, not paise.';
comment on column public.bragbook_orders.event_id is 'Use this same eventID for the browser Meta Purchase event.';
alter table public.bragbook_orders enable row level security;
revoke all privileges on table public.bragbook_orders from public, anon, authenticated;
grant all privileges on table public.bragbook_orders to service_role;
-- No public policies: only the server service role can access purchases.
commit;
