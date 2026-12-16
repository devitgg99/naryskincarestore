-- Required by Telegram shop PayWay checkout to map the ABA transaction to its order.
alter table public.orders
  add column if not exists invoice_number text;

create index if not exists idx_orders_invoice_number
  on public.orders (invoice_number);

-- Refresh PostgREST's schema cache so Vercel functions can use the new column.
notify pgrst, 'reload schema';
