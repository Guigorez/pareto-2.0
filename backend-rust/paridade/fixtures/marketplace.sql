-- Synthetic marketplace finance fixture for disposable local PostgreSQL only.
INSERT INTO companies (id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at)
VALUES (1,'marketplace-parity','Marketplace fixture','local','local','local','local','local','public',true,now()),
       (2,'marketplace-parity-other','Other marketplace fixture','local','local','local','local','local','public',true,now());
INSERT INTO "user" (id,email,name,role,is_superuser) VALUES
 ('marketplace-reader','reader@example.test','Reader','user',false),
 ('marketplace-other','other@example.test','Other','user',false),
 ('marketplace-manager','manager@example.test','Manager','user',false);
INSERT INTO account ("accountId","providerId","userId") VALUES
 ('marketplace-reader-sub','clerk','marketplace-reader'),
 ('marketplace-other-sub','clerk','marketplace-other'),
 ('marketplace-manager-sub','clerk','marketplace-manager');
INSERT INTO user_companies (user_id,company_id,role,is_default) VALUES
 ('marketplace-reader',1,'user',true),('marketplace-other',2,'user',true),
 ('marketplace-manager',1,'user',true);
INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at)
 VALUES ('finance.marketplace_manage','finance','marketplace_manage',false,now(),now()),
        ('finance.marketplace_confirm','finance','marketplace_confirm',false,now(),now());
INSERT INTO access_roles(company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at)
 VALUES (1,'marketplace-manager','Marketplace manager','global',false,true,now(),now());
INSERT INTO access_role_capabilities(role_id,capability_id,created_at)
 SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c
 WHERE r.company_id=1 AND r.slug='marketplace-manager'
   AND c.key IN ('finance.marketplace_manage', 'finance.marketplace_confirm');
INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at)
 SELECT 1,'marketplace-manager',id,true,now(),now() FROM access_roles
 WHERE company_id=1 AND slug='marketplace-manager';

INSERT INTO marketplace_sales_uploads
 (id,company_id,marketplace,original_filename,total_records,total_faturamento,total_frete,total_comissoes,total_lucro_liquido,segregation_summary,status,created_at)
VALUES
 (5101,1,'shopee','shopee-jun.csv',2,150.25,12.50,18.25,119.50,'[{"empresa_tag":"AnimoShop","total_records":2,"total_faturamento":"150.25","total_frete":"12.50","total_comissoes":"18.25","total_lucro_liquido":"119.50"}]','processed','2026-06-12T12:00:00Z'),
 (5102,1,'amazon','amazon-may.csv',1,80.00,5.00,10.00,65.00,NULL,'processed','2026-06-02T12:00:00Z'),
 (5201,2,'shopee','other-company.csv',1,9999.99,0,0,9999.99,NULL,'processed','2026-06-20T12:00:00Z');
INSERT INTO marketplace_sales_records
 (id,upload_id,company_id,marketplace,order_id,product_name,sku,faturamento,frete,comissoes,lucro_liquido,contagem_pedidos,dia,mes,ano,empresa_tag,created_at)
VALUES
 (6101,5101,1,'shopee','ORDER-1','Produto A','SKU-A',100.25,8.50,12.25,79.50,1,10,'Junho',2026,'AnimoShop',now()),
 (6102,5101,1,'shopee','ORDER-2','Produto B','SKU-B',50.00,4.00,6.00,40.00,1,11,'Junho',2026,'Novoon',now()),
 (6103,5102,1,'amazon','ORDER-3','Produto C','SKU-C',80.00,5.00,10.00,65.00,1,31,'Maio',2026,'AnimoShop',now()),
 (6201,5201,2,'shopee','OTHER-ORDER','Other product','OTHER',9999.99,0,0,9999.99,1,10,'Junho',2026,'Other',now());
INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,freight_value,real_freight,marketplace_order_id,consolidated_at)
VALUES
 (7101,1,7101,'2026-06-10',100.10,20,'SHOPEE','entregue',1,'[]',0,8,'ORDER-1','2026-06-12T12:00:00Z'),
 (7102,1,7102,'2026-06-11',50.20,10,'SHOPEE ANIMO SHOP','entregue',1,'[]',0,NULL,'ORDER-X',NULL),
 (7103,1,7103,'2026-06-15',25.05,5,'SHOPEE','cancelado',1,'[]',0,NULL,NULL,NULL),
 (7201,2,7101,'2026-06-10',9000,0,'SHOPEE','entregue',1,'[]',0,NULL,'OTHER-ORDER',NULL),
 (7104,1,7104,'2026-07-01',200,50,'AMAZON','entregue',1,'[]',0,NULL,'ORDER-4',NULL);
INSERT INTO sale_items (sale_id,company_id,code,name,quantity,price,cost,real_commission,consolidated_at,consolidation_upload_id)
VALUES (7101,1,'SKU-A','Produto A',1,100.10,20,12,'2026-06-12T12:00:00Z',5101);

SELECT setval(pg_get_serial_sequence('marketplace_sales_uploads','id'), 5201, true);
SELECT setval(pg_get_serial_sequence('marketplace_sales_records','id'), 6201, true);
SELECT setval(pg_get_serial_sequence('sales','id'), 7201, true);
