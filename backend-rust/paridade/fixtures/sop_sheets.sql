-- Additive fixture for isolated Python/Rust SOP sheet HTTP parity.
CREATE TABLE sop_sheets (
  id serial PRIMARY KEY, company_id integer NOT NULL, name text NOT NULL,
  start_year integer NOT NULL DEFAULT 2026, start_month integer NOT NULL DEFAULT 1,
  end_year integer NOT NULL DEFAULT 2026, end_month integer NOT NULL DEFAULT 12,
  display_order integer NOT NULL DEFAULT 0, created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE sop_sheet_products (
  id serial PRIMARY KEY, sheet_id integer NOT NULL REFERENCES sop_sheets(id),
  material_id integer NOT NULL, initial_stock integer NOT NULL DEFAULT 0,
  display_order integer NOT NULL DEFAULT 0, created_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT uq_sop_sheet_product UNIQUE(sheet_id, material_id)
);
INSERT INTO "user" (id,email,name) VALUES ('sop-manager','manager@example.invalid','SOP Manager'),('sop-reader','reader@example.invalid','SOP Reader');
INSERT INTO account ("accountId","providerId","userId") VALUES ('sop-manager-sub','clerk','sop-manager'),('sop-reader-sub','clerk','sop-reader');
INSERT INTO user_companies(user_id,company_id) VALUES ('sop-manager',1),('sop-manager',2),('sop-reader',1);
INSERT INTO access_capabilities(id,key,resource,action) VALUES (900,'sales.sop_manage','sales','sop_manage');
INSERT INTO access_roles(id,company_id,slug,name,default_scope) VALUES (900,1,'sop-manager','SOP Manager','company'),(901,2,'sop-manager','SOP Manager','company');
INSERT INTO access_role_capabilities(role_id,capability_id) VALUES (900,900),(901,900);
INSERT INTO user_access_role_assignments(company_id,user_id,role_id) VALUES (1,'sop-manager',900),(2,'sop-manager',901);
INSERT INTO inventory(company_id,material_id,product_name,sku,barcode) VALUES
 (1,809,'Synthetic material','SKU-809','BC-809'),(1,810,'Second synthetic material','SKU-810','BC-810'),
 (1,811,'Zero stock material','SKU-811','BC-811'),(2,809,'Other company material','SKU-809','BC-OTHER')
ON CONFLICT (company_id,material_id) DO UPDATE SET
 product_name = EXCLUDED.product_name, sku = EXCLUDED.sku, barcode = EXCLUDED.barcode;
UPDATE product_profiles SET is_hidden = true WHERE company_id = 1 AND product_sku = 'SKU-811';
