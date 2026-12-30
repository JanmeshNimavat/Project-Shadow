-- Aegis Production PostgreSQL Schema
-- Compatible with PostgreSQL 15+ (Neon, Supabase, RDS, self-hosted).
-- Pair with Clerk auth (`clerk_user_id` + RBAC `role`), Upstash Redis rate limiting,
-- and S3/R2 object storage for raw binary evidence blobs.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, -- Clerk user ID
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  badge_number TEXT,
  department TEXT,
  role TEXT NOT NULL DEFAULT 'analyst'
    CHECK (role IN ('admin', 'investigator', 'analyst', 'viewer')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY, -- e.g. AEG-2026-XXXXXXXX
  org_id TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  assignee TEXT NOT NULL DEFAULT 'Unassigned',
  artifact_type TEXT NOT NULL,
  classification TEXT NOT NULL
    CHECK (classification IN ('Benign', 'Suspicious', 'Malicious')),
  confidence_score SMALLINT NOT NULL CHECK (confidence_score BETWEEN 0 AND 100),
  threat_type TEXT NOT NULL,
  analysis TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open'
    CHECK (status IN ('Open', 'Investigating', 'Contained', 'Closed')),
  analysis_source TEXT NOT NULL,
  indicators JSONB NOT NULL DEFAULT '[]'::jsonb,
  mitre_techniques JSONB NOT NULL DEFAULT '[]'::jsonb,
  primary_sha256 CHAR(64),
  raw_artifact_ref TEXT, -- S3/R2 object key or truncated text reference
  sla_due_at TIMESTAMPTZ,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_cases_classification ON cases(classification) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_cases_occurred_at ON cases(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_cases_indicators_gin ON cases USING GIN (indicators);

CREATE TABLE IF NOT EXISTS evidence_artifacts (
  id TEXT PRIMARY KEY, -- e.g. EV-2026-XXXXXXXX
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
  sha256 CHAR(64) NOT NULL,
  storage_key TEXT, -- S3/R2 immutable object key
  source TEXT NOT NULL,
  integrity_status TEXT NOT NULL DEFAULT 'Verified'
    CHECK (integrity_status IN ('Verified', 'Unverified', 'Tampered')),
  captured_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_case_id ON evidence_artifacts(case_id);
CREATE INDEX IF NOT EXISTS idx_evidence_sha256 ON evidence_artifacts(sha256);

-- Append-only hash-chained custody log (revoke UPDATE/DELETE from app role in prod).
CREATE TABLE IF NOT EXISTS custody_events (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (
    action IN (
      'Captured', 'Analyzed', 'Verified', 'Transferred',
      'Exported', 'Note Added', 'Status Changed', 'Archived'
    )
  ),
  note TEXT NOT NULL DEFAULT '',
  previous_hash CHAR(64) NOT NULL,
  event_hash CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custody_case_id_created ON custody_events(case_id, created_at ASC);

CREATE OR REPLACE FUNCTION prevent_custody_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'custody_events is append-only; % is prohibited.', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_custody_events_immutable ON custody_events;
CREATE TRIGGER trg_custody_events_immutable
BEFORE UPDATE OR DELETE ON custody_events
FOR EACH ROW EXECUTE FUNCTION prevent_custody_mutation();

CREATE TABLE IF NOT EXISTS case_notes (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notes_case_id ON case_notes(case_id, created_at ASC);

CREATE TABLE IF NOT EXISTS api_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT,
  route TEXT NOT NULL,
  method TEXT NOT NULL,
  status_code SMALLINT NOT NULL,
  client_ip TEXT,
  latency_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON api_audit_logs(created_at DESC);
