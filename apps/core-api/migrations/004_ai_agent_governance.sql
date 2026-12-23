-- MYNTI Core migration 004: governed AI agents and scoped tasks.
-- Agent credentials and tool secrets are never stored in these tables.

CREATE TABLE ai_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id uuid NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  status text NOT NULL DEFAULT 'disabled'
    CHECK (status IN ('disabled', 'active', 'suspended', 'retired')),
  allowed_tools text[] NOT NULL DEFAULT '{}',
  allowed_actions text[] NOT NULL DEFAULT '{}',
  max_task_seconds integer NOT NULL DEFAULT 900
    CHECK (max_task_seconds BETWEEN 1 AND 86400),
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_agents_project_org_fk
    FOREIGN KEY (project_id, organization_id)
    REFERENCES projects(id, organization_id) ON DELETE CASCADE,
  CONSTRAINT ai_agents_id_org_unique UNIQUE (id, organization_id)
);
CREATE INDEX ai_agents_org_status_idx ON ai_agents(organization_id, status);

CREATE TABLE ai_agent_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id uuid NULL,
  agent_id uuid NOT NULL,
  requested_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  task_scope jsonb NOT NULL DEFAULT '{}'::jsonb,
  requested_actions text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'awaiting_approval', 'succeeded', 'failed', 'cancelled')),
  approval_request_id uuid NULL REFERENCES approval_requests(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz NULL,
  completed_at timestamptz NULL,
  CONSTRAINT ai_agent_tasks_agent_scope_fk
    FOREIGN KEY (agent_id, organization_id)
    REFERENCES ai_agents(id, organization_id) ON DELETE CASCADE,
  CONSTRAINT ai_agent_tasks_project_org_fk
    FOREIGN KEY (project_id, organization_id)
    REFERENCES projects(id, organization_id) ON DELETE CASCADE,
  CONSTRAINT ai_agent_tasks_approval_state CHECK (
    status <> 'awaiting_approval' OR approval_request_id IS NOT NULL
  )
);
CREATE INDEX ai_agent_tasks_org_status_idx ON ai_agent_tasks(organization_id, status, created_at DESC);
CREATE INDEX ai_agent_tasks_agent_idx ON ai_agent_tasks(agent_id, created_at DESC);

CREATE TABLE ai_agent_task_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES ai_agent_tasks(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (length(trim(event_type)) BETWEEN 1 AND 100),
  outcome text NOT NULL CHECK (outcome IN ('success', 'denied', 'error', 'info')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_agent_task_events_task_created_idx
  ON ai_agent_task_events(task_id, created_at);

