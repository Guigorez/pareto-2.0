-- Additional synthetic rows for product-channel endpoint parity; apply after sales_dashboard.sql.
INSERT INTO companies (id,slug,name,erp_server,erp_database,erp_user,erp_password,schema_name)
VALUES (3,'parity-no-access','No Access','localhost','unused','unused','unused','public');

INSERT INTO inventory (company_id,material_id,product_name,sku,quantity,cost_price) VALUES
    (1,88001,'Coração Azul','SKU Árvore Teste',20,12.50),
    (2,88001,'Other Coração','SKU Árvore Teste',20,12.50);
INSERT INTO product_profiles (company_id,product_sku,tax_credit) VALUES
    (1,'SKU Árvore Teste',1.25), (2,'SKU Árvore Teste',1.25);
UPDATE app_config SET value='8' WHERE company_id=1 AND key='tax_percent';

INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,city,real_freight,difal_amount)
VALUES
    (8801,1,8801,'2026-04-10',100,25,'SHOPEE','entregue',2,'[]','SP','Campinas',10,4),
    (8802,1,8802,'2026-04-12',80,20,'MERCADO LIVRE','entregue',1,'[]','PE','Recife',8,2),
    (8803,1,8803,'2026-05-02',70,15,'SHOPEE','entregue',1,'[]','SP','Santos',7,1),
    (8804,2,8801,'2026-04-10',999,0,'SHOPEE','entregue',1,'[]','SP','Other city',0,0);
INSERT INTO sale_items (sale_id,company_id,code,name,quantity,price,cost,real_commission)
SELECT s.id,s.company_id,'88001','Coração Azul',2,40,12.5,5 FROM sales s WHERE s.company_id=1 AND s.erp_order_id=8801
UNION ALL SELECT s.id,s.company_id,'88002','Outro Item',1,20,5,1 FROM sales s WHERE s.company_id=1 AND s.erp_order_id=8801
UNION ALL SELECT s.id,s.company_id,'88001','Coração Azul',2,40,12.5,4 FROM sales s WHERE s.company_id=1 AND s.erp_order_id=8802
UNION ALL SELECT s.id,s.company_id,'88001','Coração Azul',1,70,15,3 FROM sales s WHERE s.company_id=1 AND s.erp_order_id=8803
UNION ALL SELECT s.id,s.company_id,'88001','Coração Azul',1,999,12.5,0 FROM sales s WHERE s.company_id=2 AND s.erp_order_id=8801;
INSERT INTO ad_spend (company_id,product_sku,channel,spend_date,spent) VALUES
    (1,'SKU Árvore Teste','SHOPEE','2026-04-10',6),
    (1,'SKU Árvore Teste','MERCADO LIVRE','2026-04-12',4);
