-- Save customer-uploaded Telegram Mini App profile images in the existing product-images bucket.
alter table public.telegram_miniapp_registrations
  add column if not exists profile_image_url text;

notify pgrst, 'reload schema';
