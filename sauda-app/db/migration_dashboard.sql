-- Migration: admin dashboard (S Working layout)
-- Safe to run more than once.

-- 1. Report products = the product lines on your S Working sheet
CREATE TABLE IF NOT EXISTS report_products (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  rate_unit_flag BOOLEAN NOT NULL DEFAULT false   -- sale rate unit differs from purchase rate unit
);
ALTER TABLE items ADD COLUMN IF NOT EXISTS report_product_id INTEGER REFERENCES report_products(id);
CREATE INDEX IF NOT EXISTS idx_items_report_product ON items(report_product_id);

-- 2. Daily stock by location (from the stock upload). Location 'Transit' is treated as transit.
CREATE TABLE IF NOT EXISTS stock_levels (
  stock_date DATE NOT NULL,
  report_product_id INTEGER NOT NULL REFERENCES report_products(id),
  location TEXT NOT NULL,
  qty NUMERIC NOT NULL,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (stock_date, report_product_id, location)
);

-- 3. Sales sauda: 45-day window, cancelled quantity with its date, and a lift ledger
ALTER TABLE sales_sauda
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS cancelled_qty NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cancelled_on DATE;
UPDATE sales_sauda SET expiry_date = booking_date + 45 WHERE expiry_date IS NULL;
UPDATE sales_sauda SET cancelled_qty = GREATEST(qty - sold_qty, 0), cancelled_on = created_at::date
WHERE status = 'cancelled' AND cancelled_qty = 0;

CREATE TABLE IF NOT EXISTS sales_lifts (
  id SERIAL PRIMARY KEY,
  sales_sauda_id INTEGER NOT NULL REFERENCES sales_sauda(id),
  qty NUMERIC NOT NULL,
  lift_date DATE NOT NULL DEFAULT CURRENT_DATE,
  bill_no TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sales_lifts_sauda ON sales_lifts(sales_sauda_id);
CREATE INDEX IF NOT EXISTS idx_purchase_lifts_date ON purchase_lifts(lift_date);
CREATE INDEX IF NOT EXISTS idx_sales_sauda_booking ON sales_sauda(booking_date);

-- 4. The 31 product lines, in your sheet's order
INSERT INTO report_products (name, category, sort_order, rate_unit_flag) VALUES
  ('GOLD BAKE DIAMOND', 'BAKERY', 10, false),
  ('GOLD BAKE EMARALD', 'BAKERY', 20, false),
  ('GOLD BAKE PUFF', 'BAKERY', 30, false),
  ('GOLD BAKE PUFF - SPL', 'BAKERY', 40, false),
  ('Gold Bake Ruby 15 KG BIB', 'BAKERY', 50, false),
  ('Gold D''lite Vanaspati Tin 15 Kg', 'BAKERY', 60, false),
  ('GOLD BRITE 480', 'BAKERY', 70, false),
  ('GOLD BAKE CREAM', 'BAKERY', 80, false),
  ('GOLD ICE', 'BAKERY', 90, false),
  ('Rajani VP 100 ml', 'VANASPATI CONSUMER PACK (ML)', 100, false),
  ('Rajani VP 890 GR (1X16)', 'VANASPATI CONSUMER PACK (GR)', 110, true),
  ('Rajani VP 890 GR (1 X 10)', 'VANASPATI CONSUMER PACK (GR)', 120, false),
  ('Rajani VP 445 GR', 'VANASPATI CONSUMER PACK (GR)', 130, true),
  ('Rajani VP 200 GR', 'VANASPATI CONSUMER PACK (GR)', 140, false),
  ('Rajani VP 100 GR', 'VANASPATI CONSUMER PACK (GR)', 150, false),
  ('Rajani VP 90 GR', 'VANASPATI CONSUMER PACK (GR)', 160, true),
  ('Rajani VP 45 GR', 'VANASPATI CONSUMER PACK (GR)', 170, false),
  ('Rajani VP 180 GR', 'VANASPATI CONSUMER PACK (GR)', 180, true),
  ('RAJNI GOLD VANASPATI JAR 15 KG', 'VANASPATI TIN / JAR', 190, false),
  ('RAJNI GOLD VANASPATI TIN 15 KG', 'VANASPATI TIN / JAR', 200, false),
  ('SANGEET VANASPATI TIN 15 KG', 'VANASPATI TIN / JAR', 210, false),
  ('SURYA GOLD VANASPATI TIN 15 KG', 'VANASPATI TIN / JAR', 220, false),
  ('Super Lite 1 ltr (1X10)', 'SUPER LITE', 230, false),
  ('Super Lite 15 ltr', 'SUPER LITE', 240, false),
  ('Super Lite 15 kg', 'SUPER LITE', 250, false),
  ('RAJNI GOLD Palm 800 ml', 'PALM', 260, false),
  ('SURYA GOLD REFINED PALM OLEIN 1 ltr', 'PALM', 270, false),
  ('RAJNI GOLD Palm 15 kg Classic', 'PALM', 280, false),
  ('RAJNI GOLD Palm 15 Ltr', 'PALM', 290, false),
  ('RAJNI GOLD Palm 15 kg KERNEL', 'PALM', 300, false),
  ('RAJNI GOLD Palm 15 KG', 'PALM', 310, false)
ON CONFLICT (name) DO UPDATE SET category = EXCLUDED.category, sort_order = EXCLUDED.sort_order, rate_unit_flag = EXCLUDED.rate_unit_flag;

-- 5. Link existing SIKOF items to product lines by name (SIKOF invoice names, ERP names, sheet names)
UPDATE items i SET report_product_id = rp.id
FROM (VALUES
  ('classic rajani palm 15 kg', 'RAJNI GOLD Palm 15 kg Classic'),
  ('diamond', 'GOLD BAKE DIAMOND'),
  ('emrald', 'GOLD BAKE EMARALD'),
  ('gold bake cream bakery shortening bib 14 kg', 'GOLD BAKE CREAM'),
  ('gold bake diamond bakery shortening bib 15 kg', 'GOLD BAKE DIAMOND'),
  ('gold bake diamond vanaspati for bakery bib 15 kg', 'GOLD BAKE DIAMOND'),
  ('gold bake emarald 15 kg bib', 'GOLD BAKE EMARALD'),
  ('gold bake emarald vanaspati for bakery bib 15 kg', 'GOLD BAKE EMARALD'),
  ('gold bake ruby 15 kg bib', 'Gold Bake Ruby 15 KG BIB'),
  ('gold bake ruby vanaspati for bakery bib 15kg', 'Gold Bake Ruby 15 KG BIB'),
  ('gold brite', 'GOLD BRITE 480'),
  ('gold brite 480 vanaspati for bakery bib 15 kg', 'GOLD BRITE 480'),
  ('gold cream', 'GOLD BAKE CREAM'),
  ('gold d''lite vanaaspati tin 15 kg', 'Gold D''lite Vanaspati Tin 15 Kg'),
  ('gold d''lite vanaspati tin 15 kg', 'Gold D''lite Vanaspati Tin 15 Kg'),
  ('gold delite', 'Gold D''lite Vanaspati Tin 15 Kg'),
  ('gold ice', 'GOLD ICE'),
  ('gold ice bakery shortening bib 15 kg', 'GOLD ICE'),
  ('gold puff classic vanaspati 15 kg bib', 'GOLD BAKE PUFF'),
  ('gold puff premium vanaspati 15 kg', 'GOLD BAKE PUFF - SPL'),
  ('gold puff premium vanaspati 15 kg bib', 'GOLD BAKE PUFF - SPL'),
  ('puff', 'GOLD BAKE PUFF'),
  ('rajani palm 1 ltr', 'RAJNI GOLD Palm 800 ml'),
  ('rajani palm 15 kg', 'RAJNI GOLD Palm 15 KG'),
  ('rajani palm 15 ltr', 'RAJNI GOLD Palm 15 Ltr'),
  ('rajani palm 5 ltr', 'RAJNI GOLD Palm 15 kg KERNEL'),
  ('rajani vp 100 gr', 'Rajani VP 100 GR'),
  ('rajani vp 100 ml', 'Rajani VP 100 ml'),
  ('rajani vp 15 kg jar', 'RAJNI GOLD VANASPATI JAR 15 KG'),
  ('rajani vp 15 kg tin', 'RAJNI GOLD VANASPATI TIN 15 KG'),
  ('rajani vp 180 gr', 'Rajani VP 180 GR'),
  ('rajani vp 200 gr', 'Rajani VP 200 GR'),
  ('rajani vp 445 gr', 'Rajani VP 445 GR'),
  ('rajani vp 45 gr', 'Rajani VP 45 GR'),
  ('rajani vp 890 gr (1 x 10)', 'Rajani VP 890 GR (1 X 10)'),
  ('rajani vp 890 gr (1x16)', 'Rajani VP 890 GR (1X16)'),
  ('rajani vp 90 gm', 'Rajani VP 90 GR'),
  ('rajni classic refined palm oil tin 15kg', 'RAJNI GOLD Palm 15 kg Classic'),
  ('rajni gold refined palm olein tin 15 kg', 'RAJNI GOLD Palm 15 KG'),
  ('rajni gold refined palm olein tin 15 ltr', 'RAJNI GOLD Palm 15 Ltr'),
  ('rajni gold refined palmolein oil box (800g pouch x 10 nos)', 'RAJNI GOLD Palm 800 ml'),
  ('rajni gold refined palmolien tin 15 kg', 'RAJNI GOLD Palm 15 KG'),
  ('rajni gold vanaspathi box (100 ml pouch x 100 pcs)', 'Rajani VP 100 ml'),
  ('rajni gold vanaspathi box (100 ml x 100 nos)', 'Rajani VP 100 ml'),
  ('rajni gold vanaspathi box (180 gr pouch x 50 pcs)', 'Rajani VP 180 GR'),
  ('rajni gold vanaspathi box (200 gr pouch x 50 pcs)', 'Rajani VP 200 GR'),
  ('rajni gold vanaspathi box (200 ml x 50 nos)', 'Rajani VP 200 GR'),
  ('rajni gold vanaspathi box (45 gr pouch x 200 pcs)', 'Rajani VP 45 GR'),
  ('rajni gold vanaspati box (180g pouch x 50 nos)', 'Rajani VP 180 GR'),
  ('rajni gold vanaspati box (1ltr(893g) pouch x 10 pcs)', 'Rajani VP 890 GR (1 X 10)'),
  ('rajni gold vanaspati box (1ltr(893g) pouch x 16 pcs)', 'Rajani VP 890 GR (1X16)'),
  ('rajni gold vanaspati box (200g pouch x 50 nos)', 'Rajani VP 200 GR'),
  ('rajni gold vanaspati box (45g pouch x 200 nos)', 'Rajani VP 45 GR'),
  ('rajni gold vanaspati box (500ml(446.5g) pouch x 20 pcs)', 'Rajani VP 445 GR'),
  ('rajni gold vanaspati box (890g pouch x 10 nos)', 'Rajani VP 890 GR (1 X 10)'),
  ('rajni gold vanaspati box (90g pouch x 100 nos)', 'Rajani VP 90 GR'),
  ('rajni gold vanaspati box (90g) pouch x 100 pcs)', 'Rajani VP 90 GR'),
  ('rajni gold vanaspati jar 15 kg', 'RAJNI GOLD VANASPATI JAR 15 KG'),
  ('rajni gold vanaspati tin 15 kg', 'RAJNI GOLD VANASPATI TIN 15 KG'),
  ('rajni kernel refined palm kernel oil tin 15 kg', 'RAJNI GOLD Palm 15 kg KERNEL'),
  ('ruby', 'Gold Bake Ruby 15 KG BIB'),
  ('sangeet', 'SANGEET VANASPATI TIN 15 KG'),
  ('sangeet vanaspati tin 15 kg', 'SANGEET VANASPATI TIN 15 KG'),
  ('sangeet vanspati tin 15 kg', 'SANGEET VANASPATI TIN 15 KG'),
  ('spl -puff', 'GOLD BAKE PUFF - SPL'),
  ('super lite 1 ltr (1x10)', 'Super Lite 1 ltr (1X10)'),
  ('super lite 1 ltr (1x16)', 'SURYA GOLD REFINED PALM OLEIN 1 ltr'),
  ('super lite 15 kg', 'Super Lite 15 kg'),
  ('super lite 15 ltr', 'Super Lite 15 ltr'),
  ('surya', 'SURYA GOLD VANASPATI TIN 15 KG'),
  ('surya gold refined palm olein box (850g pouch x 10 pcs) *', 'SURYA GOLD REFINED PALM OLEIN 1 ltr'),
  ('surya gold super lite ref. veg. oil (rbd palm olein) 15 kg tin', 'Super Lite 15 kg'),
  ('surya gold super lite refined vegetable oil (rbd palm olein) 15 kg tin', 'Super Lite 15 kg'),
  ('surya gold super lite refined vegetable oil (rbd palm olein), 15 ltr tin', 'Super Lite 15 ltr'),
  ('surya gold super lite refined vegetable oil box (1 ltr pouch x 10 pcs)', 'Super Lite 1 ltr (1X10)'),
  ('surya gold super lite refined vegetable oil tin 15 kg', 'Super Lite 15 ltr'),
  ('surya gold vanaspati tin 15 kg', 'SURYA GOLD VANASPATI TIN 15 KG'),
  ('surya super lite 15kg tin', 'Super Lite 15 kg'),
  ('gold bake diamond', 'GOLD BAKE DIAMOND'),
  ('gold bake emarald', 'GOLD BAKE EMARALD'),
  ('gold bake puff', 'GOLD BAKE PUFF'),
  ('gold bake puff - spl', 'GOLD BAKE PUFF - SPL'),
  ('gold bake ruby 15 kg bib', 'Gold Bake Ruby 15 KG BIB'),
  ('gold d''lite vanaspati tin 15 kg', 'Gold D''lite Vanaspati Tin 15 Kg'),
  ('gold brite 480', 'GOLD BRITE 480'),
  ('gold bake cream', 'GOLD BAKE CREAM'),
  ('gold ice', 'GOLD ICE'),
  ('rajani vp 100 ml', 'Rajani VP 100 ml'),
  ('rajani vp 890 gr (1x16)', 'Rajani VP 890 GR (1X16)'),
  ('rajani vp 890 gr (1 x 10)', 'Rajani VP 890 GR (1 X 10)'),
  ('rajani vp 445 gr', 'Rajani VP 445 GR'),
  ('rajani vp 200 gr', 'Rajani VP 200 GR'),
  ('rajani vp 100 gr', 'Rajani VP 100 GR'),
  ('rajani vp 90 gr', 'Rajani VP 90 GR'),
  ('rajani vp 45 gr', 'Rajani VP 45 GR'),
  ('rajani vp 180 gr', 'Rajani VP 180 GR'),
  ('rajni gold vanaspati jar 15 kg', 'RAJNI GOLD VANASPATI JAR 15 KG'),
  ('rajni gold vanaspati tin 15 kg', 'RAJNI GOLD VANASPATI TIN 15 KG'),
  ('sangeet vanaspati tin 15 kg', 'SANGEET VANASPATI TIN 15 KG'),
  ('surya gold vanaspati tin 15 kg', 'SURYA GOLD VANASPATI TIN 15 KG'),
  ('super lite 1 ltr (1x10)', 'Super Lite 1 ltr (1X10)'),
  ('super lite 15 ltr', 'Super Lite 15 ltr'),
  ('super lite 15 kg', 'Super Lite 15 kg'),
  ('rajni gold palm 800 ml', 'RAJNI GOLD Palm 800 ml'),
  ('surya gold refined palm olein 1 ltr', 'SURYA GOLD REFINED PALM OLEIN 1 ltr'),
  ('rajni gold palm 15 kg classic', 'RAJNI GOLD Palm 15 kg Classic'),
  ('rajni gold palm 15 ltr', 'RAJNI GOLD Palm 15 Ltr'),
  ('rajni gold palm 15 kg kernel', 'RAJNI GOLD Palm 15 kg KERNEL'),
  ('rajni gold palm 15 kg', 'RAJNI GOLD Palm 15 KG')
) AS v(item_name, rp_name)
JOIN report_products rp ON rp.name = v.rp_name
WHERE i.report_product_id IS NULL
  AND i.company_id = (SELECT id FROM companies WHERE name = 'SIKOF')
  AND lower(btrim(regexp_replace(replace(i.name, chr(160), ' '), '\s+', ' ', 'g'))) = v.item_name;

-- 6. Any product line still without an item gets one (named as SIKOF names it)
INSERT INTO items (name, company_id, category, report_product_id)
SELECT v.item_name, (SELECT id FROM companies WHERE name='SIKOF'), v.cat, rp.id
FROM (VALUES
  ('GOLD BAKE DIAMOND', 'GOLD BAKE DIAMOND VANASPATI FOR BAKERY BIB 15 KG', 'Bakery'),
  ('GOLD BAKE EMARALD', 'GOLD BAKE EMARALD VANASPATI FOR BAKERY BIB 15 KG', 'Bakery'),
  ('GOLD BAKE PUFF', 'GOLD PUFF CLASSIC VANASPATI 15 KG BIB', 'Bakery'),
  ('GOLD BAKE PUFF - SPL', 'GOLD PUFF PREMIUM VANASPATI 15 KG BIB', 'Bakery'),
  ('Gold Bake Ruby 15 KG BIB', 'GOLD BAKE RUBY VANASPATI FOR BAKERY BIB 15KG', 'Bakery'),
  ('Gold D''lite Vanaspati Tin 15 Kg', 'GOLD D''LITE VANAASPATI TIN 15 KG', 'Bakery'),
  ('GOLD BRITE 480', 'GOLD BRITE 480 VANASPATI FOR BAKERY BIB 15 KG', 'Bakery'),
  ('GOLD BAKE CREAM', 'GOLD BAKE CREAM BAKERY SHORTENING BIB 14 KG', 'Bakery'),
  ('GOLD ICE', 'GOLD ICE BAKERY SHORTENING BIB 15 KG', 'Bakery'),
  ('Rajani VP 100 ml', 'RAJNI GOLD VANASPATHI BOX (100 ML POUCH X 100 PCS)', 'Vanaspati'),
  ('Rajani VP 890 GR (1X16)', 'RAJNI GOLD VANASPATI BOX (1LTR(893G) POUCH X 16 PCS)', 'Vanaspati'),
  ('Rajani VP 890 GR (1 X 10)', 'RAJNI GOLD VANASPATI BOX (1LTR(893G) POUCH X 10 PCS)', 'Vanaspati'),
  ('Rajani VP 445 GR', 'RAJNI GOLD VANASPATI BOX (500ML(446.5G) POUCH X 20 PCS)', 'Vanaspati'),
  ('Rajani VP 200 GR', 'RAJNI GOLD VANASPATHI BOX (200 Gr POUCH X 50 PCS)', 'Vanaspati'),
  ('Rajani VP 100 GR', 'Rajani VP 100 GR', 'Vanaspati'),
  ('Rajani VP 90 GR', 'RAJNI GOLD VANASPATI BOX (90G) POUCH X 100 PCS)', 'Vanaspati'),
  ('Rajani VP 45 GR', 'RAJNI GOLD VANASPATHI BOX (45 Gr POUCH X 200 PCS)', 'Vanaspati'),
  ('Rajani VP 180 GR', 'RAJNI GOLD VANASPATHI BOX (180 Gr POUCH X 50 PCS)', 'Vanaspati'),
  ('RAJNI GOLD VANASPATI JAR 15 KG', 'RAJNI GOLD VANASPATI JAR 15 KG', 'Vanaspati'),
  ('RAJNI GOLD VANASPATI TIN 15 KG', 'RAJNI GOLD VANASPATI TIN 15 KG', 'Vanaspati'),
  ('SANGEET VANASPATI TIN 15 KG', 'SANGEET VANASPATI TIN 15 KG', 'Vanaspati'),
  ('SURYA GOLD VANASPATI TIN 15 KG', 'SURYA GOLD VANASPATI TIN 15 KG', 'Vanaspati'),
  ('Super Lite 1 ltr (1X10)', 'SURYA GOLD SUPER LITE REFINED VEGETABLE OIL BOX (1 LTR  POUCH X 10 PCS)', 'Palm'),
  ('Super Lite 15 ltr', 'SURYA GOLD SUPER LITE REFINED VEGETABLE OIL TIN 15 KG', 'Palm'),
  ('Super Lite 15 kg', 'Surya Super lite 15Kg Tin', 'Palm'),
  ('RAJNI GOLD Palm 800 ml', 'RAJNI GOLD REFINED PALMOLEIN OIL BOX (800G POUCH X 10 NOS)', 'Palm'),
  ('SURYA GOLD REFINED PALM OLEIN 1 ltr', 'SURYA GOLD REFINED PALM OLEIN BOX (850G POUCH X 10 PCS) *', 'Palm'),
  ('RAJNI GOLD Palm 15 kg Classic', 'RAJNI CLASSIC REFINED PALM OIL TIN 15KG', 'Palm'),
  ('RAJNI GOLD Palm 15 Ltr', 'RAJNI GOLD REFINED PALM OLEIN TIN 15 LTR', 'Palm'),
  ('RAJNI GOLD Palm 15 kg KERNEL', 'RAJNI KERNEL REFINED PALM KERNEL OIL TIN 15 KG', 'Palm'),
  ('RAJNI GOLD Palm 15 KG', 'RAJNI GOLD REFINED PALM OLEIN TIN 15 KG', 'Palm')
) AS v(rp_name, item_name, cat)
JOIN report_products rp ON rp.name = v.rp_name
WHERE NOT EXISTS (SELECT 1 FROM items i WHERE i.report_product_id = rp.id)
ON CONFLICT (name, company_id) DO UPDATE SET report_product_id = COALESCE(items.report_product_id, EXCLUDED.report_product_id);

-- 7. Pre-load the SIKOF dispatch-file names as aliases, so the first upload needs no mapping
INSERT INTO item_aliases (item_id, alias, company_id)
SELECT (SELECT MIN(i.id) FROM items i WHERE i.report_product_id = rp.id AND i.company_id = c.id), v.alias, c.id
FROM (VALUES
  ('GOLD BAKE CREAM BAKERY SHORTENING BIB 14 KG', 'GOLD BAKE CREAM'),
  ('GOLD BAKE DIAMOND VANASPATI FOR BAKERY BIB 15 KG', 'GOLD BAKE DIAMOND'),
  ('GOLD BAKE EMARALD VANASPATI FOR BAKERY BIB 15 KG', 'GOLD BAKE EMARALD'),
  ('GOLD BAKE RUBY VANASPATI FOR BAKERY BIB 15KG', 'Gold Bake Ruby 15 KG BIB'),
  ('GOLD BRITE 480 VANASPATI FOR BAKERY BIB 15 KG', 'GOLD BRITE 480'),
  ('GOLD D''LITE VANAASPATI TIN 15 KG', 'Gold D''lite Vanaspati Tin 15 Kg'),
  ('GOLD ICE BAKERY SHORTENING BIB 15 KG', 'GOLD ICE'),
  ('GOLD PUFF CLASSIC VANASPATI 15 KG BIB', 'GOLD BAKE PUFF'),
  ('GOLD PUFF PREMIUM VANASPATI 15 KG BIB', 'GOLD BAKE PUFF - SPL'),
  ('RAJNI CLASSIC REFINED PALM OIL TIN 15KG', 'RAJNI GOLD Palm 15 kg Classic'),
  ('RAJNI GOLD REFINED PALM OLEIN TIN 15 KG', 'RAJNI GOLD Palm 15 KG'),
  ('RAJNI GOLD REFINED PALM OLEIN TIN 15 LTR', 'RAJNI GOLD Palm 15 Ltr'),
  ('RAJNI GOLD REFINED PALMOLEIN OIL BOX (800G POUCH X 10 NOS)', 'RAJNI GOLD Palm 800 ml'),
  ('RAJNI GOLD VANASPATHI BOX (100 ML POUCH X 100 PCS)', 'Rajani VP 100 ml'),
  ('RAJNI GOLD VANASPATHI BOX (180 Gr POUCH X 50 PCS)', 'Rajani VP 180 GR'),
  ('RAJNI GOLD VANASPATHI BOX (200 Gr POUCH X 50 PCS)', 'Rajani VP 200 GR'),
  ('RAJNI GOLD VANASPATHI BOX (45 Gr POUCH X 200 PCS)', 'Rajani VP 45 GR'),
  ('RAJNI GOLD VANASPATI BOX (180G POUCH X 50 NOS)', 'Rajani VP 180 GR'),
  ('RAJNI GOLD VANASPATI BOX (1LTR(893G) POUCH X 10 PCS)', 'Rajani VP 890 GR (1 X 10)'),
  ('RAJNI GOLD VANASPATI BOX (1LTR(893G) POUCH X 16 PCS)', 'Rajani VP 890 GR (1X16)'),
  ('RAJNI GOLD VANASPATI BOX (200G POUCH X 50 NOS)', 'Rajani VP 200 GR'),
  ('RAJNI GOLD VANASPATI BOX (45G POUCH X 200 NOS)', 'Rajani VP 45 GR'),
  ('RAJNI GOLD VANASPATI BOX (500ML(446.5G) POUCH X 20 PCS)', 'Rajani VP 445 GR'),
  ('RAJNI GOLD VANASPATI BOX (890G POUCH X 10 NOS)', 'Rajani VP 890 GR (1 X 10)'),
  ('RAJNI GOLD VANASPATI BOX (90G POUCH X 100 NOS)', 'Rajani VP 90 GR'),
  ('RAJNI GOLD VANASPATI BOX (90G) POUCH X 100 PCS)', 'Rajani VP 90 GR'),
  ('RAJNI GOLD VANASPATI JAR 15 KG', 'RAJNI GOLD VANASPATI JAR 15 KG'),
  ('RAJNI GOLD VANASPATI TIN 15 KG', 'RAJNI GOLD VANASPATI TIN 15 KG'),
  ('RAJNI KERNEL REFINED PALM KERNEL OIL TIN 15 KG', 'RAJNI GOLD Palm 15 kg KERNEL'),
  ('SANGEET VANASPATI TIN 15 KG', 'SANGEET VANASPATI TIN 15 KG'),
  ('SURYA GOLD REFINED PALM OLEIN BOX (850G POUCH X 10 PCS) *', 'SURYA GOLD REFINED PALM OLEIN 1 ltr'),
  ('SURYA GOLD SUPER LITE REFINED VEGETABLE OIL (RBD PALM OLEIN) 15 KG TIN', 'Super Lite 15 kg'),
  ('SURYA GOLD SUPER LITE REFINED VEGETABLE OIL BOX (1 LTR  POUCH X 10 PCS)', 'Super Lite 1 ltr (1X10)'),
  ('SURYA GOLD SUPER LITE REFINED VEGETABLE OIL TIN 15 KG', 'Super Lite 15 ltr'),
  ('SURYA GOLD VANASPATI TIN 15 KG', 'SURYA GOLD VANASPATI TIN 15 KG'),
  ('Surya Super lite 15Kg Tin', 'Super Lite 15 kg')
) AS v(alias, rp_name)
JOIN report_products rp ON rp.name = v.rp_name
JOIN companies c ON c.name = 'SIKOF'
ON CONFLICT (alias, company_id) DO NOTHING;
