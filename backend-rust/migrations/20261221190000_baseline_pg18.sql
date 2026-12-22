-- Database audit optimization and hygiene baseline (PostgreSQL 18).
-- Idempotent reconciliation of schema drift found during the database audit.

CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

ALTER TABLE IF EXISTS public.romaneio_items
    ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

CREATE OR REPLACE VIEW v_sku_master AS
SELECT
    COALESCE(i.company_id, p.company_id) AS company_id,
    i.material_id,
    COALESCE(NULLIF(btrim(i.sku), ''), NULLIF(btrim(p.product_sku), '')) AS sku,
    COALESCE(NULLIF(btrim(p.display_name), ''), i.product_name) AS product_name,
    i.barcode,
    COALESCE(i.quantity, 0) AS stock_quantity,
    COALESCE(i.reserved, 0) AS stock_reserved,
    COALESCE(p.cost_price, i.cost_price, 0) AS effective_cost,
    p.tax_credit AS tax_credit_percent,
    p.weight_kg,
    p.height_cm,
    p.width_cm,
    p.length_cm,
    p.image_url AS photo_url,
    p.ml_product_id,
    p.tiktok_product_id,
    COALESCE(p.is_hidden, false) AS is_hidden,
    COALESCE(p.is_virtual_kit, false) AS is_virtual_kit,
    i.synced_at AS inventory_synced_at,
    p.updated_at AS profile_updated_at
FROM inventory i
FULL OUTER JOIN product_profiles p
  ON p.company_id = i.company_id
 AND btrim(p.product_sku) = btrim(i.sku);

CREATE OR REPLACE VIEW v_sku_daily_sales AS
SELECT
    s.company_id,
    s.issue_date,
    btrim(s.channel) AS channel,
    COALESCE(NULLIF(btrim(i.sku), ''), NULLIF(btrim(si.code), '')) AS sku,
    btrim(si.code) AS item_code,
    COUNT(DISTINCT s.id) AS orders_count,
    SUM(si.quantity) AS items_sold,
    SUM(si.price * si.quantity) AS gross_items_revenue,
    SUM(si.cost * si.quantity) AS total_cmv,
    SUM(COALESCE(si.real_commission, 0)) AS total_real_commission
FROM sales s
JOIN sale_items si
  ON si.sale_id = s.id
 AND si.company_id = s.company_id
LEFT JOIN inventory i
  ON i.company_id = s.company_id
 AND (btrim(i.sku) = btrim(si.code) OR i.material_id::text = btrim(si.code))
WHERE UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%CANCEL%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%REFUND%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%REEMBOLS%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%RETURN%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%DEVOLV%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT LIKE '%ESTORN%'
  AND UPPER(btrim(COALESCE(s.status, ''))) NOT IN ('NOTFOUND', 'TO_CONFIRM')
GROUP BY 1, 2, 3, 4, 5;
