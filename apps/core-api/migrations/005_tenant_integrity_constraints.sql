-- MYNTI Core migration 005: database-enforced tenant relationship integrity.
-- Forward-only constraints; safe for a newly initialized schema. Existing data must
-- pass the preflight queries in the release runbook before this migration is applied.

CREATE UNIQUE INDEX organization_memberships_user_org_unique
  ON organization_memberships(user_id, organization_id);

CREATE UNIQUE INDEX project_memberships_user_project_org_unique
  ON project_memberships(user_id, project_id, organization_id);

CREATE UNIQUE INDEX approval_requests_id_org_unique
  ON approval_requests(id, organization_id);

ALTER TABLE projects
  ADD CONSTRAINT projects_creator_membership_fk
  FOREIGN KEY (created_by_user_id, organization_id)
  REFERENCES organization_memberships(user_id, organization_id)
  ON DELETE RESTRICT;

ALTER TABLE documents
  ADD CONSTRAINT documents_creator_project_membership_fk
  FOREIGN KEY (created_by_user_id, project_id, organization_id)
  REFERENCES project_memberships(user_id, project_id, organization_id)
  ON DELETE RESTRICT;

ALTER TABLE document_versions
  ADD CONSTRAINT document_versions_creator_project_membership_fk
  FOREIGN KEY (created_by_user_id, project_id, organization_id)
  REFERENCES project_memberships(user_id, project_id, organization_id)
  ON DELETE RESTRICT;

ALTER TABLE approval_requests
  ADD CONSTRAINT approval_requests_requester_membership_fk
  FOREIGN KEY (requested_by_user_id, organization_id)
  REFERENCES organization_memberships(user_id, organization_id)
  ON DELETE RESTRICT,
  ADD CONSTRAINT approval_requests_decider_membership_fk
  FOREIGN KEY (decided_by_user_id, organization_id)
  REFERENCES organization_memberships(user_id, organization_id)
  ON DELETE RESTRICT;

ALTER TABLE audit_events
  ADD CONSTRAINT audit_events_project_org_fk
  FOREIGN KEY (project_id, organization_id)
  REFERENCES projects(id, organization_id)
  ON DELETE SET NULL (project_id),
  ADD CONSTRAINT audit_events_actor_org_fk
  FOREIGN KEY (actor_user_id, organization_id)
  REFERENCES organization_memberships(user_id, organization_id)
  ON DELETE RESTRICT;

ALTER TABLE ai_agents
  ADD CONSTRAINT ai_agents_creator_membership_fk
  FOREIGN KEY (created_by_user_id, organization_id)
  REFERENCES organization_memberships(user_id, organization_id)
  ON DELETE RESTRICT;

ALTER TABLE ai_agent_tasks
  ADD CONSTRAINT ai_agent_tasks_requester_membership_fk
  FOREIGN KEY (requested_by_user_id, organization_id)
  REFERENCES organization_memberships(user_id, organization_id)
  ON DELETE RESTRICT,
  ADD CONSTRAINT ai_agent_tasks_approval_org_fk
  FOREIGN KEY (approval_request_id, organization_id)
  REFERENCES approval_requests(id, organization_id)
  ON DELETE RESTRICT;

CREATE FUNCTION prevent_role_scope_change_with_memberships() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.organization_id IS DISTINCT FROM OLD.organization_id OR
      NEW.immutable_system_role IS DISTINCT FROM OLD.immutable_system_role)
     AND EXISTS (SELECT 1 FROM organization_memberships WHERE role_id = OLD.id) THEN
    RAISE EXCEPTION 'role_scope_in_use';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER roles_scope_immutable_when_assigned
BEFORE UPDATE OF organization_id, immutable_system_role ON roles
FOR EACH ROW EXECUTE FUNCTION prevent_role_scope_change_with_memberships();
