/* global process, Buffer */
import { appBaseUrl, dbRequest, getPayWayConfig, makeTransactionId, signPayWay, utcRequestTime } from '../../server/payway.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const cleanText = (value, max = 100) => String(value || '').trim().slice(0, max);
const send = (res, status, body) => res.status(status).json(body);

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed.' });

  let sessionId;
  try {
    const { merchantId, apiKey, baseUrl } = getPayWayConfig();
    const { items = [], customer = {}, deliveryType = 'delivery' } = req.body || {};
    const name = cleanText(customer.name, 80);
    const phone = cleanText(customer.phone, 20);
    const address = cleanText(customer.address, 220);
    if (!['delivery', 'pickup'].includes(deliveryType)) return send(res, 400, { error: 'Choose delivery or store pickup.' });
    if (!name || !phone || (deliveryType === 'delivery' && !address)) {
      return send(res, 400, { error: 'Enter your name, phone, and delivery address.' });
    }
    if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
      return send(res, 400, { error: 'Your bag must contain between 1 and 50 products.' });
    }

    const quantities = new Map();
    for (const item of items) {
      const id = String(item?.product_id || '');
      const quantity = Number(item?.quantity);
      if (!uuidPattern.test(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        return send(res, 400, { error: 'Your bag contains an invalid product or quantity. Please refresh and try again.' });
      }
      quantities.set(id, (quantities.get(id) || 0) + quantity);
    }
    if ([...quantities.values()].some((quantity) => quantity > 99)) {
      return send(res, 400, { error: 'A product quantity cannot exceed 99.' });
    }
    const ids = [...quantities.keys()];
    const products = await dbRequest(`products?shop_visible=eq.true&select=id,name_en,name_kh,shop_price,shop_supplier_id&id=in.(${ids.join(',')})`);
    if (products.length !== ids.length) return send(res, 400, { error: 'Some products are no longer available in the shop. Refresh and try again.' });
    const prices = await dbRequest(`supplier_prices?select=product_id,supplier_id,price&product_id=in.(${ids.join(',')})`);
    const priceRows = new Map((prices || []).map((row) => [`${row.product_id}:${row.supplier_id}`, Number(row.price) || 0]));
    const lineItems = products.map((product) => {
      const supplierId = product.shop_supplier_id;
      const supplierPrice = priceRows.get(`${product.id}:${supplierId}`);
      const unitPrice = Number(product.shop_price);
      if (!supplierId || !(supplierPrice > 0) || !(unitPrice > 0)) {
        throw new Error(`Shop pricing or supplying vendor is missing for ${product.name_en || product.id}.`);
      }
      const quantity = quantities.get(product.id);
      return { product_id: product.id, custom_name: product.name_kh || product.name_en, supplier_id: supplierId, supplier_price: supplierPrice, unit_price: Number(unitPrice.toFixed(2)), quantity, subtotal: Number((unitPrice * quantity).toFixed(2)) };
    });
    const deliveryFee = deliveryType === 'pickup' ? 0 : 1.5;
    const amount = Number((lineItems.reduce((sum, item) => sum + item.subtotal, 0) + deliveryFee).toFixed(2));
    if (amount < 0.01) return send(res, 400, { error: 'The order total must be at least $0.01.' });

    const tranId = makeTransactionId();
    const paymentSessions = await dbRequest('shop_payment_sessions?select=id', {
      method: 'POST',
      body: {
        invoice_number: tranId,
        customer_name: name,
        customer_phone: phone,
        location_note: deliveryType === 'pickup' ? 'Telegram shop pickup' : address,
        delivery_fee: deliveryFee,
        total_amount: amount,
        line_items: lineItems,
        status: 'pending',
      },
      prefer: 'return=representation',
    });
    sessionId = paymentSessions?.[0]?.id;
    if (!sessionId) throw new Error('Unable to start the payment session.');

    const reqTime = utcRequestTime();
    const paymentOption = 'abapay_khqr_deeplink';
    const currency = 'USD';
    const purchaseType = 'purchase';
    const lifetime = '15';
    const purchaseAmount = Number(lineItems.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2));
    const amountText = purchaseAmount.toFixed(2);
    const paywayItems = '';
    const shipping = deliveryFee.toFixed(2);
    const firstName = name.slice(0, 100);
    const lastName = '';
    const email = '';
    const callbackUrl = Buffer.from(`${appBaseUrl(req)}/api/payway/callback`).toString('base64');
    const cancelUrl = '';
    const continueSuccessUrl = '';
    const returnDeeplink = '';
    const customFields = '';
    const returnParams = JSON.stringify({ invoice_number: tranId });
    const payout = '';
    const additionalParams = '';
    const googlePayToken = '';
    const skipSuccessPage = '0';
    const creditNarration = '';
    const debitNarration = '';
    // The email's /payments/purchase endpoint uses its own HMAC order and multipart form body.
    const signedSource = [
      reqTime, merchantId, tranId, amountText, paywayItems, shipping, firstName, lastName,
      email, phone, purchaseType, paymentOption, callbackUrl, cancelUrl,
      continueSuccessUrl, returnDeeplink, currency, customFields, returnParams,
      payout, lifetime, additionalParams, googlePayToken, skipSuccessPage,
      creditNarration, debitNarration,
    ].join('');
    const hash = signPayWay(signedSource, apiKey);
    const qrPayload = new FormData();
    const signedFields = {
      req_time: reqTime,
      merchant_id: merchantId,
      tran_id: tranId,
      amount: amountText,
      firstname: firstName,
      lastname: lastName,
      email,
      phone,
      type: purchaseType,
      payment_option: paymentOption,
      items: paywayItems,
      shipping,
      currency,
      return_url: callbackUrl,
      cancel_url: cancelUrl,
      skip_success_page: skipSuccessPage,
      continue_success_url: continueSuccessUrl,
      return_deeplink: returnDeeplink,
      custom_fields: customFields,
      return_params: returnParams,
      view_type: 'hosted_view',
      payment_gate: '0',
      payout,
      additional_params: additionalParams,
      lifetime,
      credit_narration: creditNarration,
      debit_narration: debitNarration,
      google_pay_token: googlePayToken,
      hash,
    };
    Object.entries(signedFields).forEach(([key, value]) => qrPayload.append(key, value));
    const paywayResponse = await fetch(`${baseUrl}/api/payment-gateway/v1/payments/purchase`, {
      method: 'POST', body: qrPayload,
    });
    const result = await paywayResponse.json().catch(() => ({}));
    if (!paywayResponse.ok || !['0', '00'].includes(String(result?.status?.code ?? ''))) {
      console.error('PayWay QR generation failed:', paywayResponse.status, result?.status?.message);
      await dbRequest(`shop_payment_sessions?id=eq.${encodeURIComponent(sessionId)}`, { method: 'PATCH', body: { status: 'cancelled' }, prefer: 'return=minimal' }).catch(() => {});
      return send(res, 502, { error: 'Could not create the payment QR. Please try again or contact the shop.' });
    }
    return send(res, 200, {
      tranId,
      amount,
      currency,
      qrImage: result.qrImage || result.qr_image || null,
      qrString: result.qrString || result.qr_string || null,
      deeplink: result.abapay_deeplink || null,
      checkoutUrl: result.checkout_qr_url || null,
      expiresIn: Number(lifetime) * 60,
      sandbox: /sandbox/i.test(baseUrl),
    });
  } catch (error) {
    if (sessionId) await dbRequest(`shop_payment_sessions?id=eq.${encodeURIComponent(sessionId)}`, { method: 'PATCH', body: { status: 'cancelled' }, prefer: 'return=minimal' }).catch(() => {});
    const configMissing = /credentials are not configured|database access is not configured/i.test(error?.message || '');
    console.error('PayWay checkout error:', error?.message || error);
    return send(res, configMissing ? 503 : 500, { error: configMissing ? error.message : 'Checkout could not start. Please try again.' });
  }
}
