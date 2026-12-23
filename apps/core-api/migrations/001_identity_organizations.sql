-- MYNTI Core migration 001: identity and organizational foundation.
-- Schema foundation. Validate against an isolated database before any production release.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_normalized CHECK (email = lower(trim(email))),
  CONSTRAINT users_email_nonempty CHECK (length(email) > 3),
  CONSTRAINT users_email_unique UNIQUE (email)
);

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_key text NOT NULL,
  display_name text NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}',
  immutable_system_role boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT roles_key_nonempty CHECK (length(trim(role_key)) > 0),
  CONSTRAINT roles_system_scope CHECK (
    (immutable_system_role = true AND organization_id IS NULL) OR
    (immutable_system_role = false AND organization_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX roles_system_key_unique
  ON roles(role_key) WHERE organization_id IS NULL;
CREATE UNIQUE INDEX roles_org_key_unique
  ON roles(organization_id, role_key) WHERE organization_id IS NOT NULL;

CREATE TABLE organization_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited', 'active', 'suspended', 'revoked')),
  invited_by_user_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organization_memberships_unique UNIQUE (organization_id, user_id)
);

CREATE INDEX organization_memberships_user_status_idx
  ON organization_memberships(user_id, status);
CREATE INDEX organization_memberships_org_status_idx
  ON organization_memberships(organization_id, status);

-- A role must be either a system role or belong to the same organization
-- as the membership. Enforced by a trigger because the FK spans a scope rule.
CREATE FUNCTION enforce_membership_role_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE role_org uuid;
DECLARE system_role boolean;
BEGIN
  SELECT organization_id, immutable_system_role
    INTO role_org, system_role
    FROM roles WHERE id = NEW.role_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'role_not_found';
  END IF;
  IF system_role IS DISTINCT FROM true AND role_org IS DISTINCT FROM NEW.organization_id THEN
    RAISE EXCEPTION 'role_organization_mismatch';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER organization_membership_role_scope
BEFORE INSERT OR UPDATE OF organization_id, role_id ON organization_memberships
FOR EACH ROW EXECUTE FUNCTION enforce_membership_role_scope();

-- Seed permission names only through role records created by controlled server code.
-- Do not seed an owner/admin role with implicit cross-tenant privileges.
