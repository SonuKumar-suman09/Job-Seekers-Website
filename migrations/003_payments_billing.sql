-- CareerHub Payments & Employer Billing Migration (Idempotent)
CREATE TABLE IF NOT EXISTS payment_methods (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('upi', 'card', 'netbanking', 'wallet')),
  label TEXT NOT NULL,
  brand TEXT DEFAULT '',
  last4 TEXT DEFAULT '',
  expiry_month TEXT DEFAULT '',
  expiry_year TEXT DEFAULT '',
  upi_id TEXT DEFAULT '',
  provider TEXT DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_methods_company ON payment_methods(company_id);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  plan_id TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  gateway TEXT NOT NULL DEFAULT 'razorpay',
  mode TEXT NOT NULL DEFAULT 'sandbox',
  order_id TEXT NOT NULL,
  payment_id TEXT DEFAULT '',
  invoice_id TEXT DEFAULT '',
  payment_method_id TEXT DEFAULT '',
  method_summary TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'created',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payments_company ON payments(company_id, created_at DESC);
