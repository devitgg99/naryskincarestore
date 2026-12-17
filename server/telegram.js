import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 60;

export function validateTelegramInitData(initData, botToken) {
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
  return Number.isSafeInteger(user?.id) && user.id > 0 ? user : null;
}
