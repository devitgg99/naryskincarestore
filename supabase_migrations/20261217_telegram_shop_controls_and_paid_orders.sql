-- Telegram shop merchandising settings remain separate from wholesale selling prices.
alter table public.products
  add column if not exists shop_visible boolean not null default false,
  add column if not exists shop_price numeric(10, 2),
  add column if not exists shop_supplier_id uuid references public.suppliers(id) on delete set null,
  add column if not exists shop_description text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_shop_listing_complete'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_shop_listing_complete
      check (not shop_visible or (shop_price is not null and shop_price > 0 and shop_supplier_id is not null));
  end if;
end $$;

create table if not exists public.shop_payment_sessions (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  customer_name text not null,
  customer_phone text not null,
  location_note text not null default '',
  delivery_fee numeric(10, 2) not null default 0,
  total_amount numeric(10, 2) not null,
  line_items jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  order_id uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shop_payment_sessions_status_created
  on public.shop_payment_sessions(status, created_at desc);

alter table public.orders add column if not exists invoice_number text;

alter table public.shop_payment_sessions enable row level security;
revoke all on public.shop_payment_sessions from anon, authenticated;
grant all on public.shop_payment_sessions to service_role;

create or replace function public.complete_shop_payment(p_invoice_number text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.shop_payment_sessions%rowtype;
  v_customer_id uuid;
  v_order_id uuid;
  v_line_item jsonb;
begin
  select * into v_session
  from public.shop_payment_sessions
  where invoice_number = p_invoice_number
  for update;

  if not found then
    raise exception 'Shop payment session not found';
  end if;

  if v_session.order_id is not null then
    return v_session.order_id;
  end if;

  if v_session.status <> 'pending' then
    raise exception 'Shop payment session is not pending';
  end if;

  insert into public.customers(name, phone, location_note)
  values (v_session.customer_name, v_session.customer_phone, v_session.location_note)
  returning id into v_customer_id;

  insert into public.orders(customer_id, delivery_fee, total_amount, status, invoice_number, ordered_at)
  values (v_customer_id, v_session.delivery_fee, v_session.total_amount, 'paid', v_session.invoice_number, now())
  returning id into v_order_id;

  for v_line_item in select value from jsonb_array_elements(v_session.line_items)
  loop
    insert into public.order_items(
      order_id, product_id, custom_name, supplier_id, supplier_price, unit_price, quantity, subtotal
    ) values (
      v_order_id,
      (v_line_item->>'product_id')::uuid,
      v_line_item->>'custom_name',
      nullif(v_line_item->>'supplier_id', '')::uuid,
      coalesce(nullif(v_line_item->>'supplier_price', '')::numeric, 0),
      (v_line_item->>'unit_price')::numeric,
      (v_line_item->>'quantity')::numeric,
      (v_line_item->>'subtotal')::numeric
    );
  end loop;

  update public.shop_payment_sessions
  set status = 'paid', order_id = v_order_id, updated_at = now()
  where id = v_session.id;

  return v_order_id;
end;
$$;

revoke all on function public.complete_shop_payment(text) from public, anon, authenticated;
grant execute on function public.complete_shop_payment(text) to service_role;

notify pgrst, 'reload schema';
