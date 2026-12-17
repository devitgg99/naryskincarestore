-- Central registry of users who have opened the Telegram Mini App.
create table if not exists public.telegram_miniapp_registrations (
  telegram_id bigint primary key check (telegram_id > 0),
  username text,
  first_name text not null default '',
  last_name text,
  photo_url text,
  language_code text,
  first_registered_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_telegram_miniapp_registrations_last_seen
  on public.telegram_miniapp_registrations(last_seen_at desc);

alter table public.telegram_miniapp_registrations enable row level security;
revoke all on public.telegram_miniapp_registrations from anon, authenticated;
grant all on public.telegram_miniapp_registrations to service_role;

create or replace function public.record_telegram_miniapp_visit(
  p_telegram_id bigint,
  p_username text,
  p_first_name text,
  p_last_name text,
  p_photo_url text,
  p_language_code text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.telegram_miniapp_registrations (
    telegram_id, username, first_name, last_name, photo_url, language_code
  ) values (
    p_telegram_id, p_username, coalesce(p_first_name, ''), p_last_name, p_photo_url, p_language_code
  )
  on conflict (telegram_id) do update set
    username = excluded.username,
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    photo_url = excluded.photo_url,
    language_code = excluded.language_code,
    last_seen_at = now();
end;
$$;

revoke all on function public.record_telegram_miniapp_visit(bigint, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.record_telegram_miniapp_visit(bigint, text, text, text, text, text) to service_role;

notify pgrst, 'reload schema';
