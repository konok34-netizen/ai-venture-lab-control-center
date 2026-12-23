-- MYNTI Core migration 003: external identity provider subject mapping.
-- The subject is issued by the configured OIDC provider and is not user-controlled.

ALTER TABLE users ADD COLUMN external_subject text;
CREATE UNIQUE INDEX users_external_subject_unique
  ON users(external_subject)
  WHERE external_subject IS NOT NULL;

CREATE INDEX roles_org_role_id_idx ON roles(organization_id, id);
