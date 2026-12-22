-- TaskFlow | Issue #5 | PostgreSQL 17 design prototype
-- Run ONLY in a fresh disposable development database, not an existing schema.
-- Application services must enforce the transaction and authorization rules in data-dictionary.md.
BEGIN;

CREATE TABLE users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND email <> ''),
    full_name VARCHAR(100) NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 100),
    password_hash VARCHAR(255) NOT NULL CHECK (password_hash <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE auth_sessions (
    id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    refresh_token_hash VARCHAR(255) NOT NULL UNIQUE CHECK (refresh_token_hash <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    CHECK (expires_at > created_at),
    CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);

CREATE TABLE workspaces (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
    description VARCHAR(1000),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED')),
    created_by BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE workspace_members (
    workspace_id BIGINT NOT NULL REFERENCES workspaces(id),
    user_id BIGINT NOT NULL REFERENCES users(id),
    role VARCHAR(20) NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('OWNER','ADMIN','MEMBER')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, user_id)
);
-- At most one owner; at least one owner is a transactional service invariant.
CREATE UNIQUE INDEX ux_workspace_owner ON workspace_members(workspace_id) WHERE role = 'OWNER';

CREATE TABLE workspace_invitations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id BIGINT NOT NULL REFERENCES workspaces(id),
    recipient_id BIGINT NOT NULL REFERENCES users(id),
    invited_by BIGINT NOT NULL REFERENCES users(id),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING','ACCEPTED','DECLINED','EXPIRED','CANCELED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    resolved_at TIMESTAMPTZ,
    CHECK (recipient_id <> invited_by),
    CHECK (expires_at > created_at),
    CHECK ((status = 'PENDING' AND resolved_at IS NULL)
        OR (status <> 'PENDING' AND resolved_at IS NOT NULL AND resolved_at >= created_at))
);
-- Expire stale PENDING rows in a transaction before creating a new invite.
CREATE UNIQUE INDEX ux_invitation_pending ON workspace_invitations(workspace_id, recipient_id)
    WHERE status = 'PENDING';

CREATE TABLE projects (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id BIGINT NOT NULL REFERENCES workspaces(id),
    name VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
    description VARCHAR(2000),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED')),
    created_by BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id, workspace_id)
);

CREATE TABLE project_members (
    project_id BIGINT NOT NULL,
    workspace_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (project_id, user_id),
    FOREIGN KEY (project_id, workspace_id) REFERENCES projects(id, workspace_id),
    FOREIGN KEY (workspace_id, user_id) REFERENCES workspace_members(workspace_id, user_id)
);

CREATE TABLE tasks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id),
    creator_id BIGINT NOT NULL REFERENCES users(id),
    assignee_id BIGINT,
    title VARCHAR(200) NOT NULL CHECK (btrim(title) <> ''),
    description VARCHAR(10000),
    status VARCHAR(20) NOT NULL DEFAULT 'BACKLOG'
        CHECK (status IN ('BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE')),
    priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM'
        CHECK (priority IN ('LOW','MEDIUM','HIGH','URGENT')),
    start_date DATE,
    due_date DATE,
    position BIGINT NOT NULL CHECK (position >= 0),
    version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ,
    FOREIGN KEY (project_id, assignee_id) REFERENCES project_members(project_id, user_id),
    CHECK (start_date IS NULL OR due_date IS NULL OR due_date >= start_date),
    CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);

CREATE TABLE comments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task_id BIGINT NOT NULL REFERENCES tasks(id),
    author_id BIGINT NOT NULL REFERENCES users(id),
    content VARCHAR(5000) NOT NULL CHECK (btrim(content) <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ,
    CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);

CREATE INDEX ix_sessions_user ON auth_sessions(user_id);
CREATE INDEX ix_workspaces_creator ON workspaces(created_by);
CREATE INDEX ix_workspace_members_user ON workspace_members(user_id, workspace_id);
CREATE INDEX ix_invites_recipient ON workspace_invitations(recipient_id, status, created_at DESC);
CREATE INDEX ix_invites_sender ON workspace_invitations(invited_by);
CREATE INDEX ix_projects_workspace ON projects(workspace_id, status);
CREATE INDEX ix_projects_creator ON projects(created_by);
CREATE INDEX ix_project_members_workspace_user ON project_members(workspace_id, user_id);
CREATE INDEX ix_tasks_creator ON tasks(creator_id);
CREATE INDEX ix_tasks_project ON tasks(project_id);
CREATE INDEX ix_tasks_assignee ON tasks(project_id, assignee_id);
CREATE INDEX ix_tasks_board ON tasks(project_id, status, position, id) WHERE deleted_at IS NULL;
CREATE INDEX ix_tasks_due ON tasks(project_id, due_date, id) WHERE deleted_at IS NULL;
CREATE INDEX ix_comments_task ON comments(task_id);
CREATE INDEX ix_comments_author ON comments(author_id);
CREATE INDEX ix_comments_active ON comments(task_id, created_at, id) WHERE deleted_at IS NULL;

COMMIT;
