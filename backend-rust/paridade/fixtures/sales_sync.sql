-- Synthetic persisted sync history, applied only to disposable parity databases.
CREATE TABLE system_jobs (
  id varchar(64) PRIMARY KEY, company_id integer NOT NULL, job_type varchar(64) NOT NULL,
  status varchar(32) NOT NULL DEFAULT 'queued', progress integer NOT NULL DEFAULT 0,
  params text, result text, error_message text, created_at timestamp NOT NULL,
  started_at timestamp, completed_at timestamp, expires_at timestamp
);
INSERT INTO sales (id, company_id, erp_order_id, issue_date, total_value, channel, status, synced_at)
VALUES (9001, 1, 99001, '2026-06-10', 123.45, 'FIXTURE', 'entregue', '2026-06-10 12:34:56');
INSERT INTO sales (id, company_id, erp_order_id, issue_date, total_value, channel, status, synced_at)
VALUES (9002, 2, 99002, '2026-06-11', 987.65, 'FIXTURE', 'entregue', '2026-06-11 01:02:03');
INSERT INTO system_jobs VALUES
 ('sync-fixture-queued',1,'sales_sync','queued',0,'{"start_date":"2026-06-01","end_date":"2026-06-30"}',NULL,NULL,'2026-06-12 08:00:00',NULL,NULL,NULL),
 ('sync-fixture-complete',1,'sales_reconciliation','completed',100,NULL,'{"status":"completed"}',NULL,'2026-06-11 02:00:00','2026-06-11 02:00:01','2026-06-11 02:04:05',NULL),
 ('sync-fixture-other-tenant',2,'sales_sync','failed',0,NULL,NULL,'fixture error','2026-06-12 09:00:00',NULL,'2026-06-12 09:00:03',NULL);
