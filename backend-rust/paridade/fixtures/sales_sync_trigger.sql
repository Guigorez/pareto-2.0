-- After the SQLModel task fixture, in a disposable PostgreSQL database.
INSERT INTO companies(id, slug, name, erp_server, erp_database, erp_user, erp_password,
                      erp_driver, schema_name, is_active, created_at)
VALUES (3, 'sync-inactive', 'Inactive sync fixture', 'local', 'local', 'local', 'local',
        'local', 'public', false, now());

INSERT INTO access_capabilities(key, resource, action, is_sensitive, created_at, updated_at)
VALUES ('sales.sync', 'sales', 'sync', false, now(), now());

INSERT INTO access_role_capabilities(role_id, capability_id, created_at)
SELECT r.id, c.id, now()
FROM access_roles r JOIN access_capabilities c ON c.key = 'sales.sync'
WHERE r.company_id IN (1, 2);

INSERT INTO system_jobs(id, company_id, job_type, status, progress, params, created_at, started_at)
VALUES ('already-active', 1, 'sales_sync', 'running', 1, '{}', now(), now());
