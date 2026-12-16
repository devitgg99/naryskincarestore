import { markOrderPaid } from '../../server/payway.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  const tranId = String(req.body?.tran_id || '');
  if (!/^NS[A-Z0-9]{8,18}$/.test(tranId)) return res.status(400).json({ error: 'Invalid transaction reference.' });
  try {
    // Treat the pushback as a signal only; independently verify with PayWay.
    await markOrderPaid(tranId);
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('PayWay callback verification error:', error?.message || error);
    return res.status(200).json({ received: true, verified: false });
  }
}
