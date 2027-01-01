-- Each login gets an "RSM name (as in Focus)". Customer master keeps the exact Focus names;
-- a rep sees the parties mapped to HIS Focus name, whatever his login name is.
ALTER TABLE users ADD COLUMN IF NOT EXISTS rsm_name TEXT;

UPDATE users SET rsm_name = CASE lower(name)
  WHEN 'haresh'  THEN 'Haresh Jhurani'
  WHEN 'csontakke' THEN 'Sontakke'
  WHEN 'jpravin' THEN 'Pravin Jagnade'
  WHEN 'ksunil'  THEN 'Sunil Kulkarni'
  WHEN 'mshankar' THEN 'Shankar'
  WHEN 'swasim'  THEN 'Wasim oil'
  ELSE name END
WHERE role = 'sales' AND (rsm_name IS NULL OR btrim(rsm_name) = '');

-- Haresh's parties go back to his Focus name (they had been moved to "Haresh")
UPDATE parties SET salesman_name = 'Haresh Jhurani' WHERE salesman_name = 'Haresh';
UPDATE party_rsms SET rsm_name = 'Haresh Jhurani' WHERE rsm_name = 'Haresh';

-- Check: login -> Focus name, and how many customers each has
SELECT u.name AS login, u.rsm_name AS focus_name,
       (SELECT count(*) FROM parties p WHERE lower(btrim(p.salesman_name)) = lower(btrim(u.rsm_name))) AS customers
FROM users u WHERE u.role = 'sales' ORDER BY u.name;
