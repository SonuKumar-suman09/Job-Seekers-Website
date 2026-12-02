const crypto = require('crypto');

let RazorpaySdk = null;
try {
  RazorpaySdk = require('razorpay');
} catch {
  RazorpaySdk = null;
}

function getRazorpayConfig() {
  const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const configured = Boolean(keyId && keySecret && RazorpaySdk);
  const mode = !configured
    ? 'sandbox'
    : keyId.startsWith('rzp_live_')
      ? 'live'
      : 'test';
  return {
    provider: 'razorpay',
    configured,
    mode,
    keyId: configured ? keyId : null,
    keySecret: configured ? keySecret : null,
    webhookSecret: webhookSecret || null
  };
}

function getClient() {
  const cfg = getRazorpayConfig();
  if (!cfg.configured) return null;
  return new RazorpaySdk({ key_id: cfg.keyId, key_secret: cfg.keySecret });
}

function timingSafeHexEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (!bufA.length || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPaymentSignature({ orderId, paymentId, signature, secretOverride }) {
  const secret = secretOverride || getRazorpayConfig().keySecret;
  if (!secret || !orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

function verifyWebhookSignature({ rawBody, signature, secretOverride }) {
  const secret = secretOverride || getRazorpayConfig().webhookSecret;
  if (!secret || !rawBody || !signature) return false;
  const buf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const expected = crypto
    .createHmac('sha256', secret)
    .update(buf)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

// Generates a deterministic visual SVG QR placeholder for Sandbox/Test mode when live/test Razorpay API keys are not configured
function buildSandboxQrSvgDataUri(payloadText) {
  const hash = crypto.createHash('sha256').update(String(payloadText)).digest();
  const cells = 21;
  const size = 210;
  const cellPx = size / cells;
  let rects = '';
  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= cells - 7) || (r >= cells - 7 && c < 7);

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      let dark = false;
      if (isFinder(r, c)) {
        const lr = r >= cells - 7 ? r - (cells - 7) : r;
        const lc = c >= cells - 7 ? c - (cells - 7) : c;
        dark = lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
      } else {
        const idx = (r * cells + c) % hash.length;
        dark = (hash[idx] >> ((r + c) % 8)) & 1;
      }
      if (dark) {
        rects += `<rect x="${c * cellPx}" y="${r * cellPx}" width="${cellPx}" height="${cellPx}" fill="#080F20"/>`;
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#FFFFFF" rx="12"/>${rects}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

async function createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
  const cfg = getRazorpayConfig();
  const client = getClient();
  if (client) {
    const order = await client.orders.create({
      amount: amountPaise,
      currency,
      receipt,
      notes
    });
    return { order, mode: cfg.mode, keyId: cfg.keyId };
  }
  return {
    order: {
      id: `order_sandbox_${crypto.randomBytes(6).toString('hex')}`,
      amount: amountPaise,
      currency,
      receipt,
      status: 'created',
      notes
    },
    mode: 'sandbox',
    keyId: null
  };
}

async function createDynamicUpiQr({ amountPaise, orderId, name, description, notes = {}, ttlSeconds = 900 }) {
  const cfg = getRazorpayConfig();
  const client = getClient();
  const closeBy = Math.floor(Date.now() / 1000) + Math.max(120, Math.min(7200, ttlSeconds));
  const expiresAt = new Date(closeBy * 1000).toISOString();

  if (client && typeof client.qrCode?.create === 'function') {
    const qr = await client.qrCode.create({
      type: 'upi_qr',
      name: String(name || 'CareerHub India').slice(0, 60),
      usage: 'single_use',
      fixed_amount: true,
      payment_amount: amountPaise,
      description: String(description || `Order ${orderId}`).slice(0, 120),
      close_by: closeBy,
      notes: { ...notes, orderId }
    });
    return {
      qrId: qr.id,
      imageUrl: qr.image_url,
      upiUri: null,
      status: qr.status || 'active',
      expiresAt,
      mode: cfg.mode
    };
  }

  const amountInr = (amountPaise / 100).toFixed(2);
  const upiUri = `upi://pay?pa=careerhub.sandbox@okaxis&pn=CareerHub%20India&tr=${encodeURIComponent(orderId)}&am=${amountInr}&cu=INR&tn=${encodeURIComponent(description || 'CareerHub Subscription')}`;
  return {
    qrId: `qr_sandbox_${crypto.randomBytes(6).toString('hex')}`,
    imageUrl: buildSandboxQrSvgDataUri(upiUri),
    upiUri,
    status: 'active',
    expiresAt,
    mode: 'sandbox'
  };
}

module.exports = {
  getRazorpayConfig,
  getClient,
  verifyPaymentSignature,
  verifyWebhookSignature,
  createOrder,
  createDynamicUpiQr
};
