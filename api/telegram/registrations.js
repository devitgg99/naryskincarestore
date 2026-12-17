import { timingSafeEqual } from 'node:crypto';
import { dbRequest } from '../../server/payway.js';

const PAGE_SIZE = 100;

function hasAdminAccess(req) {
  const expected = process.env.TELEGRAM_REGISTRATIONS_ADMIN_KEY || '';
  const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!expected || supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  if (!process.env.TELEGRAM_REGISTRATIONS_ADMIN_KEY) {
    return res.status(503).json({ error: 'Telegram registration admin access is not configured.' });
  }
  if (!hasAdminAccess(req)) return res.status(401).json({ error: 'Admin key is missing or incorrect.' });

  const url = new URL(req.url, 'https://local.invalid');
  const requestedOffset = Number(url.searchParams.get('offset') || 0);
  const offset = Number.isSafeInteger(requestedOffset) && requestedOffset >= 0 ? requestedOffset : 0;

  try {
    const rows = await dbRequest(
      `telegram_miniapp_registrations?select=telegram_id,username,first_name,last_name,photo_url,profile_image_url,language_code,first_registered_at,last_seen_at&order=first_registered_at.desc&limit=${PAGE_SIZE}&offset=${offset}`
    );
    return res.status(200).json({ registrations: rows || [], hasMore: (rows || []).length === PAGE_SIZE });
  } catch (error) {
    console.error('Telegram registration list failed:', error?.message || error);
    return res.status(503).json({ error: 'Could not load Telegram registrations.' });
  }
}
