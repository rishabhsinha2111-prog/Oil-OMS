-- Warehouse on indents and dispatch requests; DD indents wait for an invoice number.
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS warehouse TEXT;
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS invoice_no TEXT;
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS invoiced_at TIMESTAMPTZ;
ALTER TABLE dispatch_requests ADD COLUMN IF NOT EXISTS warehouse TEXT;

-- Daily price list: one rate per SKU line, per warehouse, per day.
CREATE TABLE IF NOT EXISTS price_list (
  price_date DATE NOT NULL,
  report_product_id INTEGER NOT NULL REFERENCES report_products(id),
  warehouse TEXT NOT NULL,
  rate NUMERIC NOT NULL,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (price_date, report_product_id, warehouse)
);
