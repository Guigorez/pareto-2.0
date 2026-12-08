-- Standalone data setup for sales listing/top-products HTTP parity.
-- Apply after sales_dashboard.sql to reuse its isolated auth/schema tables.
DELETE FROM sale_items;
DELETE FROM sales;
DELETE FROM ad_spend;
DELETE FROM inventory;
DELETE FROM product_profiles;
DELETE FROM app_config;

INSERT INTO app_config(company_id,key,value) VALUES
 (1,'tax_percent','0'),(1,'commission_percent','0'),(1,'ads_percent','0'),
 (1,'freight_percent','0'),(1,'logistics_fixed_per_order','0'),
 (1,'logistics_fixed_per_item','0'),(1,'marketplace_SHOPEE_commission','0'),
 (1,'marketplace_SHOPEE_freight','0');

INSERT INTO product_profiles(company_id,product_sku,display_name,image_url,tax_credit,is_hidden)
VALUES (1,'SKU-A','Alfa','https://fixture.invalid/alfa.png',0,false),
       (1,'SKU-B','Beta',NULL,0,false),
       (1,'SKU-C','Legado',NULL,0,false),
       (2,'SKU-X','Segunda empresa',NULL,0,false);

INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items)
VALUES
 (101,1,9101,'2026-04-10',100,0,'SHOPEE','entregue',2,'[{"code":"SKU-A","name":"Alfa","quantity":1,"price":80,"cost":10},{"code":"SKU-B","name":"Beta","quantity":1,"price":20,"cost":5}]'),
 (102,1,9102,'2026-04-11',50,0,'MERCADO LIVRE','entregue',1,'[{"code":"SKU-C","name":"Legado","quantity":2,"price":20,"total":40,"cost_price":4}]'),
 (103,1,9103,'2026-04-12',999,0,'SHOPEE','cancelado',1,'[{"code":"SKU-A","name":"Alfa","quantity":1,"price":999,"cost":0}]'),
 (201,2,9201,'2026-04-10',777,0,'SHOPEE','entregue',1,'[{"code":"SKU-X","name":"Segunda empresa","quantity":1,"price":777,"cost":7}]');

INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost)
VALUES (101,1,'SKU-A','Alfa',1,80,10),(101,1,'SKU-B','Beta',1,20,5),
       (103,1,'SKU-A','Alfa',1,999,0),(201,2,'SKU-X','Segunda empresa',1,777,7);

INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,channel,status,items_count,uf,real_freight)
VALUES (104,1,9104,'2026-06-03',100,'SHOPEE','entregue',1,'PE',-8),
       (105,1,9105,'2026-06-04',50,'SHOPEE','entregue',1,'SP',-2),
       (106,1,9106,'2026-07-05',100,'AMAZON','entregue',2,'SP',NULL);

INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost,real_commission)
VALUES (104,1,'SKU-A','Alfa',1,100,10,-12),
       (105,1,'SKU-A','Alfa',1,50,10,-3),
       (106,1,'SKU-E','Grupo E',1,80,10,NULL),
       (106,1,'SKU-F','Grupo F',1,20,5,NULL);

INSERT INTO ad_spend(company_id,product_sku,channel,spend_date,spent)
VALUES (1,'SKU-A','SHOPEE','2026-06-03',6),
       (1,'SKU-E','AMAZON','2026-07-05',20);
