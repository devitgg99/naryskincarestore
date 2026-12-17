import { dbRequest } from '../../server/payway.js';
import { validateTelegramInitData } from '../../server/telegram.js';

const BUCKET = 'product-images';

const deleteStoredImage = async (baseUrl, storageKey, imagePath) => {
  if (!imagePath) return;
  const encodedPath = imagePath.split('/').map(encodeURIComponent).join('/');
  await fetch(`${baseUrl}/storage/v1/object/${BUCKET}/${encodedPath}`, {
    method: 'DELETE',
    headers: { apikey: storageKey, Authorization: `Bearer ${storageKey}` },
  }).catch(() => {});
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const storageKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!botToken || !supabaseUrl || !storageKey) return res.status(503).json({ error: 'Telegram profile storage is not configured.' });

  const user = validateTelegramInitData(req.body?.initData, botToken);
  if (!user) return res.status(401).json({ error: 'Invalid or expired Telegram launch data.' });

  const imageData = String(req.body?.imageData || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([a-z\d+/]+=*)$/i);
  if (!imageData) return res.status(400).json({ error: 'Choose a JPEG, PNG, or WebP profile photo.' });
  const imageBuffer = Buffer.from(imageData[2], 'base64');
  if (!imageBuffer.length || imageBuffer.length > 1024 * 1024) return res.status(413).json({ error: 'Profile photo is too large.' });

  const baseUrl = supabaseUrl.replace(/\/$/, '');
  const mimeType = imageData[1].toLowerCase();
  const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const imagePath = `products/telegram-profiles/${user.id}/profile-${Date.now()}.${extension}`;
  const encodedPath = imagePath.split('/').map(encodeURIComponent).join('/');

  try {
    const uploadResponse = await fetch(`${baseUrl}/storage/v1/object/${BUCKET}/${encodedPath}`, {
      method: 'POST',
      headers: {
        apikey: storageKey,
        Authorization: `Bearer ${storageKey}`,
        'Content-Type': mimeType,
        'x-upsert': 'false',
      },
      body: imageBuffer,
    });
    if (!uploadResponse.ok) {
      console.error('Telegram profile image upload failed:', uploadResponse.status, await uploadResponse.text());
      return res.status(503).json({ error: 'Could not upload the profile photo to Supabase Storage.' });
    }

    const imageUrl = `${baseUrl}/storage/v1/object/public/${BUCKET}/${encodedPath}`;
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
    await dbRequest(`telegram_miniapp_registrations?telegram_id=eq.${user.id}`, {
      method: 'PATCH',
      body: { profile_image_url: imageUrl },
      prefer: 'return=minimal',
    });
    const previousUrl = String(req.body?.previousImageUrl || '');
    try {
      const previous = new URL(previousUrl);
      const oldPrefix = `/storage/v1/object/public/${BUCKET}/products/telegram-profiles/${user.id}/`;
      if (previous.origin === baseUrl && previous.pathname.startsWith(oldPrefix)) {
        const oldPath = decodeURIComponent(previous.pathname.slice(`/storage/v1/object/public/${BUCKET}/`.length));
        if (oldPath !== imagePath) await deleteStoredImage(baseUrl, storageKey, oldPath);
      }
    } catch {
      // Ignore invalid or older local-only photo values.
    }
    return res.status(200).json({ ok: true, profileImageUrl: imageUrl });
  } catch (error) {
    await deleteStoredImage(baseUrl, storageKey, imagePath);
    console.error('Telegram profile image save failed:', error?.message || error);
    return res.status(503).json({ error: 'Could not save the Telegram profile image.' });
  }
}
