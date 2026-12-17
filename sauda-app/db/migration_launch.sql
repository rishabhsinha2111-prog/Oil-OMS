-- Indent vehicle + warehouse receiving, and list rate on sales saudas.
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS vehicle_mt NUMERIC;
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS indent_qty NUMERIC;
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ;
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS received_by TEXT;
ALTER TABLE sales_sauda ADD COLUMN IF NOT EXISTS list_rate NUMERIC;

UPDATE indent_sauda SET indent_qty = qty WHERE indent_qty IS NULL;
-- Indents placed before this change count as already received, so today's stock numbers do not move.
UPDATE indent_sauda SET received_at = indent_date::timestamp AT TIME ZONE 'Asia/Kolkata', received_by = 'migration'
 WHERE received_at IS NULL AND warehouse IN ('Jejuri','Mumbai','Nagpur');
