-- Synthetic data for GET /api/v1/sales/analytics/elasticity parity.
-- Apply after sales_dashboard.sql, only on disposable local PostgreSQL 18.
INSERT INTO companies (id,slug,name,erp_server,erp_database,erp_user,erp_password,schema_name)
VALUES
    (3,'parity-elasticity','Elasticity Fixture','localhost','unused','unused','unused','public'),
    (4,'parity-elasticity-secondary','Elasticity Secondary','localhost','unused','unused','unused','public');
INSERT INTO user_companies (user_id,company_id) VALUES ('parity-user',3),('parity-user',4);

-- Main tenant: sparse periods, a zero-demand week, and an extreme cancelled
-- order. The endpoint includes all three without status or outlier filtering.
INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items)
VALUES
    (9301,3,9301,'2026-04-12',999,0,'TEST','entregue',99,'[]'), -- before range
    (9302,3,9302,'2026-04-14',50,0,'TEST','entregue',5,'[]'),
    (9303,3,9303,'2026-04-21',100,0,'TEST','entregue',2,'[]'),
    (9304,3,9304,'2026-04-22',10000,0,'TEST','cancelado',20,'[]'), -- outlier/status
    (9305,3,9305,'2026-04-28',300,0,'TEST','entregue',8,'[]'),
    -- 2026-05-04 week intentionally empty
    (9306,3,9306,'2026-05-13',80,0,'TEST','entregue',4,'[]'),
    (9307,3,9307,'2026-05-18',100,0,'TEST','entregue',2,'[]'),
    (9308,3,9308,'2026-05-20',40,0,'TEST','entregue',1,'[]'),
    (9309,3,9309,'2026-05-27',0,0,'TEST','entregue',0,'[]'),
    (9310,3,9310,'2026-06-01',40,0,'TEST','entregue',1,'[]'),
    (9311,3,9311,'2026-06-03',60,0,'TEST','entregue',3,'[]'),
    (9312,3,9312,'2026-06-04',700,0,'TEST','entregue',70,'[]'), -- after end
    (9401,4,9401,'2026-04-14',900,0,'TEST','entregue',90,'[]');
