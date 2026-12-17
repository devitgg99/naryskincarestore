import { createHmac, timingSafeEqual } from 'node:crypto';
import { dbRequest } from '../../server/payway.js';

const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 60;

function validateInitData(initData, botToken) {
  if (typeof initData !== 'string' || !initData || initData.length > 8192) return null;

  const params = new URLSearchParams(initData);
  const entries = [...params.entries()];
  if (entries.some(([key], index) => entries.findIndex(([otherKey]) => otherKey === key) !== index)) return null;

  const receivedHash = params.get('hash');
  if (!receivedHash || !/^[a-f\d]{64}$/i.test(receivedHash)) return null;

  const dataCheckString = entries
    .filter(([key]) => key !== 'hash')
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = createHmac('sha256', botToken).update('WebAppData').digest();
  const calculatedHash = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const suppliedHash = Buffer.from(receivedHash, 'hex');
  if (suppliedHash.length !== calculatedHash.length || !timingSafeEqual(suppliedHash, calculatedHash)) return null;

  const authDate = Number(params.get('auth_date'));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(authDate) || now - authDate > MAX_AUTH_AGE_SECONDS || authDate - now > MAX_FUTURE_SKEW_SECONDS) return null;

  let user;
  try {
    user = JSON.parse(params.get('user') || 'null');
  } catch {
    return null;
  }
  if (!Number.isSafeInteger(user?.id) || user.id <= 0) return null;

  return user;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) return res.status(503).json({ error: 'Telegram registration tracking is not configured.' });

  const user = validateInitData(req.body?.initData, botToken);
  if (!user) return res.status(401).json({ error: 'Invalid or expired Telegram launch data.' });

  try {
    await dbRequest('rpc/record_telegram_miniapp_visit', {
      method: 'POST',
      body: {
        p_telegram_id: user.id,
        p_username: user.username || null,
        p_first_name: user.first_name || '',
        p_last_name: user.last_name || null,
        p_photo_url: user.photo_url || null,
        p_language_code: user.language_code || null,
      },
    });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Telegram registration save failed:', error?.message || error);
    return res.status(503).json({ error: 'Could not save Telegram registration.' });
  }
}
