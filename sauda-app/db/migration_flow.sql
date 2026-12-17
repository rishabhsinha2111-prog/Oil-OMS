-- Dispatch flow: Sales request -> Accounts approve/hold -> Warehouse dispatches (DD: Ganesh) -> Dispatched.

-- 1) Warehouse manager logins (one per warehouse)
ALTER TABLE users ADD COLUMN IF NOT EXISTS warehouse TEXT;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin','purchase','sales','warehouse'));

INSERT INTO users (name, role, pin, active, warehouse)
SELECT v.name, 'warehouse', v.pin, true, v.wh
FROM (VALUES ('Jejuri Warehouse','4417','Jejuri'), ('Mumbai Warehouse','6038','Mumbai'), ('Nagpur Warehouse','7251','Nagpur')) AS v(name, pin, wh)
WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.name = v.name);

-- 2) New dispatch request statuses: held, dispatched (replaces invoiced)
ALTER TABLE dispatch_requests DROP CONSTRAINT IF EXISTS dispatch_requests_status_check;
UPDATE dispatch_requests SET status = 'dispatched' WHERE status = 'invoiced';
ALTER TABLE dispatch_requests ADD CONSTRAINT dispatch_requests_status_check
  CHECK (status IN ('pending','held','approved','dispatched','rejected','cancelled'));
ALTER TABLE dispatch_requests ADD COLUMN IF NOT EXISTS hold_reason TEXT;
