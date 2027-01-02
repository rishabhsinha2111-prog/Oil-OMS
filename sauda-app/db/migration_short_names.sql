-- Short product names (shown to sales reps and on the phone dashboard).
-- Full names stay untouched: the Sales Order / billing always uses the full name.
ALTER TABLE report_products ADD COLUMN IF NOT EXISTS short_name TEXT;

UPDATE report_products SET short_name = CASE
  WHEN upper(name) LIKE '%DIAMOND%'                            THEN 'Diamond'
  WHEN upper(name) LIKE '%EMARALD%' OR upper(name) LIKE '%EMERALD%' THEN 'Emerald'
  WHEN upper(name) LIKE '%RUBY%'                               THEN 'Ruby'
  WHEN upper(name) LIKE '%LITE%'                               THEN 'D''Lite'
  WHEN upper(name) LIKE '%PUFF CLASSIC%'                       THEN 'Puff Classic'
  WHEN upper(name) LIKE '%PUFF SPECIAL%'                       THEN 'Puff Special'
  WHEN upper(name) LIKE '%PUFF PREMIUM%'                       THEN 'Puff Premium'
  WHEN upper(name) LIKE '%BOX%' AND upper(name) LIKE '%180G%'  THEN 'VP 200ml'
  WHEN upper(name) LIKE '%BOX%' AND upper(name) LIKE '%1LTR%' AND upper(name) LIKE '%X 16%' THEN 'VP 1ltr x 16'
  WHEN upper(name) LIKE '%BOX%' AND upper(name) LIKE '%1LTR%' AND upper(name) LIKE '%X 10%' THEN 'VP 1ltr x 10'
  WHEN upper(name) LIKE '%BOX%' AND (upper(name) LIKE '%500ML%' OR upper(name) LIKE '%445G%') THEN 'VP 500ml'
  WHEN upper(name) LIKE '%BOX%' AND upper(name) LIKE '%45G%'   THEN 'VP 50ml'
  WHEN upper(name) LIKE '%BOX%' AND upper(name) LIKE '%90G%'   THEN 'VP 100ml'
  WHEN upper(name) LIKE '%JAR%'                                THEN 'Rajni Jar'
  WHEN upper(name) LIKE '%PALMOLIEN%'                          THEN 'Rajni Palmolien'
  WHEN upper(name) LIKE 'RAJNI%TIN%'                           THEN 'Rajni Tin'
  WHEN upper(name) LIKE 'SANGEET%'                             THEN 'Sangeet Tin'
  WHEN upper(name) LIKE 'SURYA%'                               THEN 'Surya Tin'
  ELSE short_name END;

-- Check: full name -> short name (anything with an empty short name will show full name)
SELECT name AS full_name, short_name FROM report_products ORDER BY sort_order, id;
