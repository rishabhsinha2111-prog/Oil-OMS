-- 1) Sales saudas booked by reps wait for admin approval before they count anywhere.
ALTER TABLE sales_sauda ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE sales_sauda ADD COLUMN IF NOT EXISTS approved_by TEXT;
ALTER TABLE sales_sauda ADD COLUMN IF NOT EXISTS approved_on TIMESTAMPTZ;
ALTER TABLE sales_sauda ADD COLUMN IF NOT EXISTS reject_reason TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_sauda_approval_chk') THEN
    ALTER TABLE sales_sauda ADD CONSTRAINT sales_sauda_approval_chk CHECK (approval_status IN ('pending','approved','rejected'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_sales_sauda_approval ON sales_sauda(approval_status);

-- 2) Dispatch requests: rep asks, accounts approves, then enters the invoice number.
CREATE TABLE IF NOT EXISTS dispatch_requests (
  id SERIAL PRIMARY KEY,
  party_id INTEGER NOT NULL REFERENCES parties(id),
  rsm TEXT,
  requested_by TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','invoiced','rejected','cancelled')),
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  reject_reason TEXT,
  invoice_no TEXT,
  invoiced_by TEXT,
  invoiced_at TIMESTAMPTZ,
  notes TEXT
);
CREATE TABLE IF NOT EXISTS dispatch_request_lines (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES dispatch_requests(id) ON DELETE CASCADE,
  sales_sauda_id INTEGER NOT NULL REFERENCES sales_sauda(id),
  qty NUMERIC NOT NULL CHECK (qty > 0)
);
CREATE INDEX IF NOT EXISTS idx_dispatch_requests_status ON dispatch_requests(status);
CREATE INDEX IF NOT EXISTS idx_dispatch_lines_request ON dispatch_request_lines(request_id);
CREATE INDEX IF NOT EXISTS idx_dispatch_lines_sauda ON dispatch_request_lines(sales_sauda_id);
ALTER TABLE sales_lifts ADD COLUMN IF NOT EXISTS dispatch_request_id INTEGER REFERENCES dispatch_requests(id);
