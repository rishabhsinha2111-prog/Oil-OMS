-- Sales order export numbering: one counter per warehouse.
CREATE TABLE IF NOT EXISTS so_counters (
  warehouse TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  branch TEXT NOT NULL,
  next_no INTEGER NOT NULL DEFAULT 1
);
INSERT INTO so_counters (warehouse, code, branch, next_no) VALUES
  ('Jejuri','JE','JEJURI OIL',1),
  ('Nagpur','NP','NAGPUR',1),
  ('Mumbai','MU','MUMBAI',1),
  ('DD','HO','OIL DD',1)
ON CONFLICT (warehouse) DO NOTHING;
ALTER TABLE dispatch_requests ADD COLUMN IF NOT EXISTS so_no TEXT;
