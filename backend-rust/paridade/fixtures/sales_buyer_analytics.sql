-- Synthetic buyer analytics rows. Apply after sales_dashboard.sql on a fresh disposable database.
DELETE FROM sale_items;
DELETE FROM sales;
UPDATE companies SET name='Animo Shop Fixture',trading_name='Animo Shop' WHERE id=1;

INSERT INTO sales(id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,city,gender,freight_value)
VALUES
 (301,1,9301,'2026-04-10',100,0,'SHOPEE ANIMO SHOP','entregue',3,
  '[{"name":"AirFryer Compacta","quantity":2,"price":30},{"name":"Beta Normal","quantity":1,"price":40}]','SP','Sao Paulo','M',10),
 (302,1,9302,'2026-04-11',60,0,'MERCADO LIVRE','entregue',2,
  '[{"name":"Fritadeira Premium","quantity":1,"price":40,"total":40},{"name":"Gamma Normal","quantity":2,"price":10,"total":20}]','RJ','Rio de Janeiro','Feminino',6),
 (303,1,9303,'2026-04-12',30,0,'AMAZON','entregue',1,
  '[{"name":"Legacy Mulher","quantity":3,"price":10}]',NULL,NULL,'Mulher',3),
 (304,1,9304,'2026-04-13',10,0,'OUTROS','cancelado',0,'[]','',NULL,NULL,1),
 (305,1,9305,'2026-05-10',500,0,'SHOPEE','entregue',1,
  '[{"name":"Outside Period","quantity":1,"price":500}]','SP',NULL,'M',50),
 (401,2,9401,'2026-04-10',999,0,'SHOPEE','entregue',1,
  '[{"name":"Secondary Company","quantity":10,"price":99.9}]','SP',NULL,'M',99);

INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost)
VALUES
 (301,1,'301-A','AirFryer Compacta',2,30,0),
 (301,1,'301-B','Beta Normal',1,40,0),
 (303,1,'303-A','Legacy Mulher',3,10,0),
 (401,2,'401-A','Secondary Company',10,99.9,0);

INSERT INTO sales(company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,gender,freight_value)
VALUES (1,9306,CURRENT_DATE,25,0,'TIKTOK','entregue',1,
        '[{"name":"Current Period Fixture","quantity":1,"price":25}]','Homem',2);
