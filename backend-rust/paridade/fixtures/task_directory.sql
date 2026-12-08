-- Extend the disposable SQLModel task fixture with two companies and three teams.
INSERT INTO teams(id, name, created_at)
VALUES (11, 'Execution', now()), (12, 'Other company', now()), (13, 'Other team', now());
INSERT INTO team_companies(team_id, company_id, role)
VALUES (11, 1, 'user'), (12, 2, 'user'), (13, 1, 'user');

INSERT INTO "user"(id, name, email, image, role)
VALUES ('team-lead', 'Team Lead', 'lead@example.test', 'avatar', 'user'),
       ('team-worker', 'Team Worker', 'worker@example.test', NULL, 'user'),
       ('legacy-member', 'Legacy Member', 'legacy@example.test', NULL, 'user'),
       ('expired-member', 'Expired Member', 'expired@example.test', NULL, 'user'),
       ('other-company-user', 'Other Company User', 'other-user@example.test', NULL, 'user'),
       ('company-supervisor', 'Company Supervisor', 'supervisor@example.test', NULL, 'user');
INSERT INTO account("accountId","providerId","userId")
VALUES ('team-lead-sub', 'clerk', 'team-lead');
INSERT INTO user_companies(user_id, company_id, role, is_default)
VALUES ('team-lead', 1, 'user', false),
       ('company-supervisor', 1, 'supervisor', false),
       ('other-company-user', 2, 'user', false);
INSERT INTO team_members(team_id, user_id) VALUES (11, 'legacy-member');
INSERT INTO organization_team_memberships
    (company_id, team_id, user_id, membership_role, authority_level, is_active, ends_at, created_at, updated_at)
VALUES (1, 11, 'team-lead', 'lead', 'management', true, NULL, now(), now()),
       (1, 11, 'team-worker', 'member', 'execution', true, NULL, now(), now()),
       (1, 11, 'expired-member', 'lead', 'management', true, now() - interval '1 day', now(), now()),
       (2, 12, 'other-company-user', 'lead', 'management', true, NULL, now(), now());

INSERT INTO operational_responsibilities(id,company_id,team_id,slug,name,description,default_scope,is_sensitive,is_active,created_at,updated_at)
VALUES (101,1,NULL,'company','Company responsibility','General work','company',false,true,now(),now()),
       (102,1,11,'execution','Execution responsibility',NULL,'team',false,true,now(),now()),
       (103,1,13,'other-team','Other team responsibility',NULL,'team',false,true,now(),now()),
       (104,1,11,'inactive','Inactive responsibility',NULL,'team',false,false,now(),now()),
       (105,2,12,'other-company','Second company responsibility',NULL,'team',false,true,now(),now());
