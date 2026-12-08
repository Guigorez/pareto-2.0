-- Synthetic, disposable fixture for GET /api/v1/sales/dashboard parity checks.
-- Apply only to a fresh local PostgreSQL database (loopback).
CREATE TABLE companies (
    id integer PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    trading_name text,
    erp_server text NOT NULL,
    erp_database text NOT NULL,
    erp_user text NOT NULL,
    erp_password text NOT NULL,
    erp_driver text NOT NULL DEFAULT 'ODBC Driver 17 for SQL Server',
    schema_name text NOT NULL DEFAULT 'public',
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE "user" (
    id text PRIMARY KEY,
    email text,
    name text,
    nickname text,
    image text
);
CREATE TABLE account (
    "accountId" text NOT NULL,
    "providerId" text NOT NULL,
    "userId" text NOT NULL
);
CREATE TABLE user_companies (
    user_id varchar(64) NOT NULL,
    company_id integer NOT NULL,
    role text NOT NULL DEFAULT 'user',
    is_default boolean NOT NULL DEFAULT false,
    PRIMARY KEY (user_id, company_id)
);
CREATE TABLE team_companies (
    team_id integer NOT NULL,
    company_id integer NOT NULL
);
CREATE TABLE team_members (
    team_id integer NOT NULL,
    user_id varchar(64) NOT NULL
);
CREATE TABLE app_config (
    id serial PRIMARY KEY,
    company_id integer,
    key text NOT NULL,
    value text NOT NULL,
    description text,
    UNIQUE (company_id, key)
);
CREATE TABLE inventory (
    id serial PRIMARY KEY,
    company_id integer NOT NULL,
    material_id integer NOT NULL,
    product_name text NOT NULL,
    sku text,
    barcode text,
    quantity double precision NOT NULL DEFAULT 0,
    reserved double precision NOT NULL DEFAULT 0,
    cost_price numeric(14,4) NOT NULL DEFAULT 0,
    synced_at timestamp NOT NULL DEFAULT now(),
    UNIQUE (company_id, material_id)
);
CREATE TABLE product_profiles (
    id serial PRIMARY KEY,
    company_id integer NOT NULL,
    product_sku text NOT NULL,
    display_name text,
    image_url text,
    weight_kg double precision,
    height_cm double precision,
    width_cm double precision,
    length_cm double precision,
    storage_cost_m2 numeric(14,2),
    units_per_pallet double precision,
    supplier_name text,
    supplier_moq double precision,
    supplier_lead_time integer,
    ncm text,
    ean text,
    qc_score double precision,
    qc_problems text,
    notes text,
    is_hidden boolean NOT NULL DEFAULT false,
    is_virtual_kit boolean NOT NULL DEFAULT false,
    tax_credit numeric(14,4) NOT NULL DEFAULT 0,
    cost_price numeric(14,4),
    shopee_product_id text,
    tiktok_product_id text,
    ml_product_id text,
    tags text NOT NULL DEFAULT '[]',
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now(),
    UNIQUE (company_id, product_sku)
);
CREATE TABLE purchase_item (
    company_id integer NOT NULL,
    product_sku text,
    photo_url text
);
CREATE TABLE sales (
    id serial PRIMARY KEY,
    company_id integer NOT NULL,
    erp_order_id integer NOT NULL,
    issue_date date NOT NULL,
    order_hour integer,
    total_value numeric(14,2) NOT NULL,
    total_cost numeric(14,2) NOT NULL DEFAULT 0,
    channel text NOT NULL,
    status text NOT NULL,
    items_count integer NOT NULL DEFAULT 0,
    items text NOT NULL DEFAULT '[]',
    uf text,
    city text,
    gender text,
    freight_value numeric(14,2) NOT NULL DEFAULT 0,
    difal_amount numeric(14,2) DEFAULT 0,
    real_freight numeric(14,2),
    marketplace_order_id text,
    consolidated_at timestamp,
    real_ads_cost numeric(14,2),
    ads_consolidated_at timestamp,
    synced_at timestamp,
    UNIQUE (company_id, erp_order_id)
);
CREATE TABLE sale_items (
    id serial PRIMARY KEY,
    sale_id integer NOT NULL,
    company_id integer NOT NULL,
    code text,
    name text,
    quantity double precision NOT NULL DEFAULT 0,
    price numeric(14,2) NOT NULL DEFAULT 0,
    cost numeric(14,4) NOT NULL DEFAULT 0,
    real_commission numeric(14,2),
    consolidated_at timestamp,
    consolidation_upload_id integer,
    UNIQUE (sale_id, code)
);
CREATE TABLE ad_spend (
    id serial PRIMARY KEY,
    company_id integer NOT NULL,
    ads_group_id integer,
    product_sku text NOT NULL,
    channel text NOT NULL,
    spend_date date NOT NULL,
    marketplace text,
    ads_category text NOT NULL DEFAULT 'DIARIO',
    import_managed boolean NOT NULL DEFAULT false,
    budget numeric(14,2) NOT NULL DEFAULT 0,
    spent numeric(14,2) NOT NULL DEFAULT 0,
    orders_with_ads integer NOT NULL DEFAULT 0,
    total_orders integer NOT NULL DEFAULT 0,
    impressions integer NOT NULL DEFAULT 0,
    clicks integer NOT NULL DEFAULT 0,
    revenue numeric(14,2) NOT NULL DEFAULT 0,
    items_sold integer NOT NULL DEFAULT 0,
    add_to_cart integer NOT NULL DEFAULT 0,
    ads_consolidated_at timestamp,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now(),
    UNIQUE (company_id, product_sku, channel, spend_date)
);
CREATE TABLE ads_product_groups (
    id serial PRIMARY KEY,
    company_id integer NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    channel text NOT NULL DEFAULT 'GLOBAL',
    marketplace text,
    allocation_rule text NOT NULL DEFAULT 'equal',
    status text NOT NULL DEFAULT 'active',
    notes text,
    shopee_product_id text,
    tiktok_product_id text,
    ml_product_id text,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now(),
    UNIQUE (company_id, code, channel)
);
CREATE TABLE ads_product_group_items (
    id serial PRIMARY KEY,
    company_id integer NOT NULL,
    group_id integer NOT NULL,
    product_sku text NOT NULL,
    allocation_weight double precision,
    is_primary boolean NOT NULL DEFAULT false,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now(),
    UNIQUE (company_id, group_id, product_sku)
);
CREATE TABLE smart_goals (
    id serial PRIMARY KEY,
    company_id integer NOT NULL,
    year integer NOT NULL,
    month integer NOT NULL,
    target_revenue numeric(14,2) NOT NULL DEFAULT 0,
    target_orders integer NOT NULL DEFAULT 0,
    target_items integer NOT NULL DEFAULT 0,
    status text NOT NULL DEFAULT 'draft',
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now(),
    UNIQUE (company_id, year, month)
);

INSERT INTO companies (id,slug,name,erp_server,erp_database,erp_user,erp_password,schema_name)
VALUES (1,'parity-fixture','Parity Fixture','localhost','unused','unused','unused','public');
INSERT INTO "user" (id,email,name) VALUES ('parity-user','fixture@example.invalid','Fixture');
INSERT INTO account ("accountId","providerId","userId") VALUES ('parity-sub','clerk','parity-user');
INSERT INTO user_companies (user_id,company_id) VALUES ('parity-user',1);
INSERT INTO companies (id,slug,name,erp_server,erp_database,erp_user,erp_password,schema_name)
VALUES (2,'parity-secondary','Secondary Fixture','localhost','unused','unused','unused','public');
INSERT INTO user_companies (user_id,company_id) VALUES ('parity-user',2);

INSERT INTO app_config (company_id,key,value) VALUES
    (1,'tax_percent','0'),
    (1,'marketplace_SHOPEE_difal','0'),
    (1,'marketplace_SHOPEE_commission','0'),
    (1,'commission_percent','0'),
    (1,'freight_percent','0'),
    (1,'logistics_fixed_per_order','0'),
    (1,'logistics_fixed_per_item','3'),
    (1,'ads_percent','6.5'),
    (1,'marketplace_ML_difal','2'),
    (1,'marketplace_ML_commission','10'),
    (1,'marketplace_ML_freight','4'),
    (1,'marketplace_AMAZON_commission_rules','[{"minPrice":0,"maxPrice":49.99,"percent":10,"fixedFee":0,"pixSubsidyPercent":0},{"minPrice":50,"maxPrice":null,"percent":5,"fixedFee":0,"pixSubsidyPercent":0}]'),
    (1,'marketplace_AMAZON_freight_rules','{"priceTiers":[{"minPrice":50,"maxPrice":99.99},{"minPrice":100,"maxPrice":null}],"weightRows":[{"minWeightKg":0,"values":[4,6]},{"minWeightKg":3,"values":[8,10]}]}');

INSERT INTO product_profiles (company_id,product_sku,tax_credit,weight_kg) VALUES
    (1,'SKU-A',0,NULL), (1,'SKU-B',0,NULL), (1,'SKU-C',0,NULL),
    (1,'SKU-E',0,2), (1,'SKU-F',0,4);

-- A multi-product order. Filtering Alfa should produce net contribution 69;
-- charging Beta's R$3 item logistics as well is the historical Rust regression (66).
INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,city,freight_value,difal_amount)
VALUES (1,1,1001,'2026-04-10',100,0,'SHOPEE','entregue',2,
        '[{"code":"SKU-A","name":"Alfa","quantity":1,"price":80,"cost":8},{"code":"SKU-B","name":"Beta","quantity":1,"price":20,"cost":0}]',
        'SP','Sao Paulo',0,0);
INSERT INTO sale_items (sale_id,company_id,code,name,quantity,price,cost)
VALUES (1,1,'SKU-A','Alfa',1,80,8),(1,1,'SKU-B','Beta',1,20,0);

-- Separate SKU/channel/date rows exercise Ads and previous-period comparisons.
INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,city,freight_value,difal_amount)
VALUES
    (2,1,1002,'2026-04-12',50,5,'SHOPEE','entregue',1,'[{"code":"SKU-C","name":"Gamma","quantity":1,"price":50,"cost":5}]','RJ','Rio de Janeiro',0,0),
    (4,1,1004,'2026-04-13',100,40,'MERCADO LIVRE','entregue',1,'[{"code":"SKU-D","name":"Delta","quantity":1,"price":100,"cost":40}]','PE','Recife',0,0),
    (3,1,1003,'2026-03-10',40,8,'SHOPEE','entregue',1,'[{"code":"SKU-A","name":"Alfa","quantity":1,"price":40,"cost":8}]','SP','Campinas',0,0);
INSERT INTO sale_items (sale_id,company_id,code,name,quantity,price,cost)
VALUES (2,1,'SKU-C','Gamma',1,50,5),(4,1,'SKU-D','Delta',1,100,40),(3,1,'SKU-A','Alfa',1,40,8);
INSERT INTO ad_spend (company_id,product_sku,channel,spend_date,spent,revenue)
VALUES (1,'SKU-C','SHOPEE','2026-04-12',7,35),(1,'SKU-A','SHOPEE','2026-03-10',2,20);
INSERT INTO smart_goals (company_id,year,month,target_revenue,target_orders,target_items,status)
VALUES (1,2026,4,500,10,20,'active');
INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,city)
VALUES (5,2,2001,'2026-04-10',999,100,'SHOPEE','entregue',1,
        '[{"code":"SKU-SECONDARY","name":"Empresa Secundaria","quantity":1,"price":999,"cost":100}]','SP','Sao Paulo');
INSERT INTO sale_items (sale_id,company_id,code,name,quantity,price,cost)
VALUES (5,2,'SKU-SECONDARY','Empresa Secundaria',1,999,100);
INSERT INTO ads_product_groups (id,company_id,code,name,channel,status)
VALUES (1,1,'VOLTAGE-EF','Voltage E/F','GLOBAL','active');
INSERT INTO ads_product_group_items (company_id,group_id,product_sku,is_primary)
VALUES (1,1,'SKU-E',true),(1,1,'SKU-F',false);
INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,city)
VALUES (6,1,1006,'2026-05-15',100,15,'AMAZON','entregue',2,
        '[{"code":"SKU-E","name":"Grupo E","quantity":1,"price":80,"cost":10},{"code":"SKU-F","name":"Grupo F","quantity":1,"price":20,"cost":5}]','SP','Sao Paulo');
INSERT INTO sale_items (sale_id,company_id,code,name,quantity,price,cost)
VALUES (6,1,'SKU-E','Grupo E',1,80,10),(6,1,'SKU-F','Grupo F',1,20,5);
INSERT INTO ad_spend (company_id,product_sku,channel,spend_date,spent,revenue)
VALUES (1,'SKU-E','AMAZON','2026-05-15',20,80);
