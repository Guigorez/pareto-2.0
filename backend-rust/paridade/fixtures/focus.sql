CREATE TABLE companies (id integer primary key, slug text unique not null, is_active boolean not null default true);
INSERT INTO companies(id,slug) VALUES (1,'pareto-test'),(2,'other-company');
CREATE TABLE tasks (
 id serial primary key, company_id integer not null, title varchar(255) not null, board_id integer, description text,
 status text not null default 'todo', priority text not null default 'medium', approval_state text not null default 'not_required',
 approval_requested_by varchar(64), approval_requested_at timestamp, approval_decided_by varchar(64), approval_decided_at timestamp, approval_reason varchar(1000),
 start_date date, due_date date, completed_at timestamp, project varchar(100), visibility_scope text not null default 'general',
 owner_id varchar(64), team_id varchar(64), responsibility_id integer, edit_lock_user_id varchar(64), edit_lock_at timestamp,
 tags text, assignees text, subtasks text, requires_evidence boolean not null default false,
 waiting_third_party_since timestamp, waiting_third_party_entity varchar(120), evidence_text text, evidence_url varchar(500),
 evidence_protocol varchar(100), evidence_registered_by varchar(64), evidence_registered_at timestamp,
 version integer not null default 1, archived_at timestamp, archived_by varchar(64), archive_reason varchar(1000),
 blocked_from_status varchar(24), blocked_at timestamp, blocked_by varchar(64), blocked_reason varchar(1000),
 created_at timestamp not null default current_timestamp,
 updated_at timestamp not null default current_timestamp
);
INSERT INTO tasks(id,company_id,title,status,visibility_scope,owner_id,subtasks,tags,assignees) VALUES
 (101,1,'Focus fixture task','todo','personal','u1','[]','[]','[]'),
 (102,1,'Candidate fixture task','todo','personal','u1','[]','[]','[]'),
 (202,2,'Other tenant blocked task','blocked','general',NULL,'[]','[]','[]');
CREATE TABLE daily_plans (
 id serial primary key, company_id integer not null, user_id varchar(64) not null, local_date date not null,
 timezone varchar(64) not null default 'America/Sao_Paulo', created_at timestamp not null default current_timestamp,
 updated_at timestamp not null default current_timestamp, unique(company_id,user_id,local_date)
);
CREATE TABLE daily_plan_items (
 id serial primary key, daily_plan_id integer not null, task_id integer not null, position integer not null default 0,
 commitment_status varchar(24) not null default 'queued', source varchar(24) not null default 'manual',
 scheduled_start_at timestamp, scheduled_end_at timestamp, created_at timestamp not null default current_timestamp,
 updated_at timestamp not null default current_timestamp, unique(daily_plan_id,task_id)
);
CREATE TABLE focus_sessions (
 id serial primary key, company_id integer not null, user_id varchar(64) not null, task_id integer not null,
 started_at timestamp not null, ended_at timestamp, end_reason varchar(24), source_client varchar(24) not null default 'web',
 created_at timestamp not null default current_timestamp, updated_at timestamp not null default current_timestamp
);
CREATE UNIQUE INDEX uq_focus_sessions_active_user ON focus_sessions(company_id,user_id) WHERE ended_at IS NULL;
CREATE TABLE task_focus_plans (
 id serial primary key, company_id integer not null, task_id integer not null unique, objective text not null,
 next_action text, completion_criteria text not null default '[]', evidence text not null default '[]', source varchar(24) not null default 'manual',
 version integer not null default 1, created_by varchar(64) not null, updated_by varchar(64) not null,
 created_at timestamp not null default current_timestamp, updated_at timestamp not null default current_timestamp
);
CREATE TABLE task_activity (
 id serial primary key, company_id integer not null, task_id integer not null, actor_id varchar(64) not null,
 event_type varchar(40) not null, source_client varchar(24) not null default 'web', reason varchar(255),
 from_status varchar(24), to_status varchar(24), payload text, created_at timestamp not null default current_timestamp
);
CREATE TABLE task_checklist_items (
 id serial primary key, company_id integer not null, task_id integer not null, title varchar(255) not null,
 position integer not null default 0, required boolean not null default true, completed boolean not null default false,
 completed_by varchar(64), completed_at timestamp, created_at timestamp not null default current_timestamp,
 updated_at timestamp not null default current_timestamp
);
INSERT INTO task_checklist_items(company_id,task_id,title,position,required,completed) VALUES(1,101,'Confirm required fixture',0,TRUE,FALSE);
CREATE TABLE task_dependencies (
 id serial primary key, company_id integer not null, task_id integer not null, depends_on_task_id integer not null,
 dependency_type varchar(24) not null default 'blocks', created_by varchar(64), created_at timestamp not null default current_timestamp,
 unique(task_id,depends_on_task_id)
);
CREATE TABLE organization_team_memberships (
 company_id integer not null, user_id varchar(64) not null, team_id varchar(64) not null, is_active boolean not null default true,
 starts_at timestamp, ends_at timestamp, authority_level varchar(24)
);
