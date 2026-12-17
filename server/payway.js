/* global process */
import { createHmac, randomBytes } from 'node:crypto';

const PAYWAY_PATH = '/api/payment-gateway/v1/payments';

export function getPayWayConfig() {
  const merchantId = process.env.PAYWAY_MERCHANT_ID;
  const apiKey = process.env.PAYWAY_API_KEY;
  if (!merchantId || !apiKey) throw new Error('PayWay credentials are not configured.');
  const production = process.env.PAYWAY_ENV === 'production';
  return {
    merchantId,
    apiKey,
    baseUrl: process.env.PAYWAY_BASE_URL || (production ? 'https://checkout.payway.com.kh' : 'https://checkout-sandbox.payway.com.kh'),
  };
}

function getDatabaseConfig() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Server database access is not configured.');
  return { url: url.replace(/\/$/, ''), key };
}

export function signPayWay(value, apiKey) {
  return createHmac('sha512', apiKey).update(value).digest('base64');
}

export function utcRequestTime() {
  const date = new Date();
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}${String(date.getUTCHours()).padStart(2, '0')}${String(date.getUTCMinutes()).padStart(2, '0')}${String(date.getUTCSeconds()).padStart(2, '0')}`;
}

export async function dbRequest(path, { method = 'GET', body, prefer } = {}) {
  const { url, key } = getDatabaseConfig();
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    console.error('Shop database request failed:', response.status, data?.message || data);
    throw new Error('Unable to save or retrieve the order.');
  }
  return data;
}

function responseStatusOk(response) {
  const code = String(response?.status?.code ?? response?.status?.status_code ?? '');
  return response?.status?.message?.toLowerCase?.().includes('success') || code === '0' || code === '00';
}

export async function checkPayWayTransaction(tranId) {
  const { merchantId, apiKey, baseUrl } = getPayWayConfig();
  const reqTime = utcRequestTime();
  const payload = {
    req_time: reqTime,
    merchant_id: merchantId,
    tran_id: tranId,
    hash: signPayWay(`${reqTime}${merchantId}${tranId}`, apiKey),
  };
  const response = await fetch(`${baseUrl}${PAYWAY_PATH}/check-transaction-2`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !responseStatusOk(data)) throw new Error('Unable to verify payment with PayWay.');
  return data?.data || {};
}

export function isApprovedPayment(details, expectedAmount, expectedCurrency = 'USD') {
  if (Number(details?.payment_status_code) !== 0 && String(details?.payment_status || '').toUpperCase() !== 'APPROVED') return false;
  const paidAmount = Number(details?.total_amount ?? details?.payment_amount);
  const paidCurrency = String(details?.payment_currency || expectedCurrency).toUpperCase();
  return paidCurrency === expectedCurrency && Number.isFinite(paidAmount) && Math.abs(paidAmount - expectedAmount) < 0.011;
}

export async function markOrderPaid(tranId) {
  const encodedId = encodeURIComponent(tranId);
  const sessions = await dbRequest(`shop_payment_sessions?invoice_number=eq.${encodedId}&select=id,total_amount,status,order_id`);
  const session = sessions?.[0];
  if (session) {
    if (session.order_id) return { paid: true, order: { id: session.order_id } };
    if (session.status !== 'pending') return { paid: false, order: { id: session.id } };
    const details = await checkPayWayTransaction(tranId);
    if (!isApprovedPayment(details, Number(session.total_amount), 'USD')) return { paid: false, order: { id: session.id } };
    const createdOrderId = await dbRequest('rpc/complete_shop_payment', {
      method: 'POST',
      body: { p_invoice_number: tranId },
    });
    const orderId = typeof createdOrderId === 'string' ? createdOrderId : createdOrderId?.id;
    return { paid: true, order: { id: orderId } };
  }

  // Complete legacy pending orders created before the unpaid checkout-session flow.
  const rows = await dbRequest(`orders?invoice_number=eq.${encodedId}&select=id,total_amount,status,invoice_number`);
  const order = rows?.[0];
  if (!order) throw new Error('Order not found.');
  if (order.status === 'paid') return { paid: true, order };
  const details = await checkPayWayTransaction(tranId);
  const paid = isApprovedPayment(details, Number(order.total_amount), 'USD');
  if (!paid) return { paid: false, order };
  const updated = await dbRequest(`orders?id=eq.${encodeURIComponent(order.id)}`, {
    method: 'PATCH',
    body: { status: 'paid' },
    prefer: 'return=representation',
  });
  return { paid: true, order: updated?.[0] || { ...order, status: 'paid' } };
}

export function makeTransactionId() {
  return `NS${Date.now().toString(36)}${randomBytes(4).toString('hex')}`.toUpperCase().slice(0, 20);
}

export function appBaseUrl(request) {
  const configured = process.env.PUBLIC_APP_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (configured) return `${String(configured).startsWith('http') ? '' : 'https://'}${configured}`.replace(/\/$/, '');
  return `${request.headers['x-forwarded-proto'] || 'https'}://${request.headers.host}`;
}
