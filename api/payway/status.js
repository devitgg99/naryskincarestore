import { markOrderPaid } from '../../server/payway.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  const tranId = String(req.query?.tran_id || '');
  if (!/^NS[A-Z0-9]{8,18}$/.test(tranId)) return res.status(400).json({ error: 'Invalid transaction reference.' });
  try {
    const result = await markOrderPaid(tranId);
    return res.status(200).json({ status: result.paid ? 'paid' : 'pending', orderId: result.paid ? result.order.id : null });
  } catch (error) {
    console.error('PayWay status check error:', error?.message || error);
    return res.status(502).json({ error: 'Payment status is temporarily unavailable.' });
  }
}
