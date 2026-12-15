-- Indents can now be tied to a party's sales sauda, and several lines can be placed together as one indent.
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS sales_sauda_id INTEGER REFERENCES sales_sauda(id);
ALTER TABLE indent_sauda ADD COLUMN IF NOT EXISTS batch_id TEXT;
CREATE INDEX IF NOT EXISTS idx_indent_sauda_sales ON indent_sauda(sales_sauda_id);
