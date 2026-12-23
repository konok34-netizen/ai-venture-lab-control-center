-- MYNTI Core migration 002: projects, documents, approvals and audit history.
-- Schema foundation. Validate against an isolated database before any production release.

CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived', 'closed')),
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT projects_id_org_unique UNIQUE (id, organization_id)
);

CREATE INDEX projects_org_status_idx ON projects(organization_id, status);

CREATE TABLE project_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  project_id uuid NOT NULL,
  user_id uuid NOT NULL,
  access_level text NOT NULL DEFAULT 'member'
    CHECK (access_level IN ('viewer', 'member', 'manager')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_memberships_project_org_fk
    FOREIGN KEY (project_id, organization_id)
    REFERENCES projects(id, organization_id) ON DELETE CASCADE,
  CONSTRAINT project_memberships_org_user_fk
    FOREIGN KEY (organization_id, user_id)
    REFERENCES organization_memberships(organization_id, user_id) ON DELETE CASCADE,
  CONSTRAINT project_memberships_unique UNIQUE (project_id, user_id)
);

CREATE INDEX project_memberships_user_status_idx
  ON project_memberships(user_id, status);

-- Documents store metadata and version pointers, not raw file bytes.
-- File storage must be private and accessed through a separately authorized service.
CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  project_id uuid NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 240),
  description text NOT NULL DEFAULT '',
  storage_key text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
  checksum_sha256 text NOT NULL CHECK (checksum_sha256 ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived', 'deleted')),
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documents_id_org_project_unique UNIQUE (id, organization_id, project_id),
  CONSTRAINT documents_project_org_fk
    FOREIGN KEY (project_id, organization_id)
    REFERENCES projects(id, organization_id) ON DELETE CASCADE,
  CONSTRAINT documents_storage_key_unique UNIQUE (storage_key)
);

CREATE INDEX documents_project_status_idx
  ON documents(organization_id, project_id, status);

CREATE TABLE document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  project_id uuid NOT NULL,
  document_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number > 0),
  storage_key text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
  checksum_sha256 text NOT NULL CHECK (checksum_sha256 ~ '^[a-f0-9]{64}$'),
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_versions_document_scope_fk
    FOREIGN KEY (document_id, organization_id, project_id)
    REFERENCES documents(id, organization_id, project_id) ON DELETE CASCADE,
  CONSTRAINT document_versions_number_unique UNIQUE (document_id, version_number)
);

-- Approval requests are generic: a request can concern any typed resource.
-- The application must validate resource existence and scope before insertion.
CREATE TABLE approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id uuid NULL,
  request_type text NOT NULL CHECK (length(trim(request_type)) BETWEEN 1 AND 100),
  subject_type text NOT NULL CHECK (length(trim(subject_type)) BETWEEN 1 AND 100),
  subject_id uuid NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 240),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'expired')),
  requested_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  decided_by_user_id uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
  due_at timestamptz NULL,
  decided_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT approval_requests_project_org_fk
    FOREIGN KEY (project_id, organization_id)
    REFERENCES projects(id, organization_id) ON DELETE CASCADE,
  CONSTRAINT approval_decision_consistency CHECK (
    (status IN ('approved', 'rejected') AND decided_by_user_id IS NOT NULL AND decided_at IS NOT NULL)
    OR status NOT IN ('approved', 'rejected')
  )
);

CREATE INDEX approval_requests_org_status_created_idx
  ON approval_requests(organization_id, status, created_at DESC);
CREATE INDEX approval_requests_project_status_idx
  ON approval_requests(project_id, status) WHERE project_id IS NOT NULL;

CREATE TABLE approval_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_request_id uuid NOT NULL REFERENCES approval_requests(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected', 'cancelled')),
  decided_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX approval_decisions_request_created_idx
  ON approval_decisions(approval_request_id, created_at);

-- Append-only audit history. Denied actions and failures must also be recorded
-- by the application, using outcome='denied' or outcome='error'.
CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NULL REFERENCES organizations(id) ON DELETE SET NULL,
  project_id uuid NULL REFERENCES projects(id) ON DELETE SET NULL,
  actor_user_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (length(trim(action)) BETWEEN 1 AND 160),
  resource_type text NOT NULL CHECK (length(trim(resource_type)) BETWEEN 1 AND 100),
  resource_id text NULL,
  outcome text NOT NULL CHECK (outcome IN ('success', 'denied', 'error')),
  correlation_id text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_events_org_created_idx
  ON audit_events(organization_id, created_at DESC);
CREATE INDEX audit_events_actor_created_idx
  ON audit_events(actor_user_id, created_at DESC);
CREATE INDEX audit_events_resource_idx
  ON audit_events(resource_type, resource_id);

CREATE FUNCTION prevent_audit_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_events_are_append_only';
END;
$$;

CREATE TRIGGER audit_events_no_mutation
BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_events
FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_event_mutation();
