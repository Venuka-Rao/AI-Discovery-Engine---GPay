-- Phase 2 local runs database. Baseline research.sqlite stays untouched.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS imports (
  import_id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  file_fingerprint TEXT NOT NULL,
  mapping_version TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  input_count INTEGER NOT NULL,
  accepted_count INTEGER NOT NULL,
  quarantined_count INTEGER NOT NULL,
  dry_run INTEGER NOT NULL DEFAULT 0,
  UNIQUE (file_fingerprint, mapping_version, dry_run)
);

CREATE TABLE IF NOT EXISTS records (
  record_id TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  import_id TEXT NOT NULL REFERENCES imports(import_id),
  origin TEXT,
  platform TEXT,
  thread_id TEXT,
  source_ref TEXT,
  source_url TEXT,
  rating TEXT,
  published_date TEXT,
  context TEXT,
  text_raw TEXT NOT NULL,
  text_normalised TEXT NOT NULL,
  text_version TEXT NOT NULL,
  language TEXT,
  truncation_flag INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (record_id, revision)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_records_id_text
  ON records(record_id, text_version);

CREATE INDEX IF NOT EXISTS idx_records_norm ON records(text_normalised);
CREATE INDEX IF NOT EXISTS idx_records_origin ON records(origin);

CREATE TABLE IF NOT EXISTS quarantine (
  quarantine_id INTEGER PRIMARY KEY AUTOINCREMENT,
  import_id TEXT NOT NULL REFERENCES imports(import_id),
  row_number INTEGER,
  attempted_record_id TEXT,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dispositions (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  stage TEXT NOT NULL,
  decision TEXT NOT NULL,
  reason TEXT,
  duplicate_of TEXT,
  rules_version TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL,
  FOREIGN KEY (record_id, revision) REFERENCES records(record_id, revision)
);

CREATE INDEX IF NOT EXISTS idx_disp_record ON dispositions(record_id, revision);
CREATE INDEX IF NOT EXISTS idx_disp_rules ON dispositions(rules_version, decision);

CREATE TABLE IF NOT EXISTS approvals (
  approval_id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  sanitised_text_digest TEXT NOT NULL,
  approval_scope TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'denied',
  reason TEXT,
  reviewer TEXT,
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (record_id, revision) REFERENCES records(record_id, revision)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_approvals_unique
  ON approvals(record_id, revision, approval_scope) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS privacy_flags (
  flag_id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  flag_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (record_id, revision) REFERENCES records(record_id, revision)
);

CREATE TABLE IF NOT EXISTS reconciliation_runs (
  recon_id TEXT PRIMARY KEY,
  log_path TEXT NOT NULL,
  log_fingerprint TEXT NOT NULL,
  created_at TEXT NOT NULL,
  total INTEGER NOT NULL,
  duplicates INTEGER NOT NULL,
  low_signal INTEGER NOT NULL,
  outside_screen INTEGER NOT NULL,
  candidates INTEGER NOT NULL,
  unmatched_raw INTEGER NOT NULL,
  unmatched_log INTEGER NOT NULL,
  parent_posts INTEGER NOT NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS near_duplicates (
  pair_id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id TEXT NOT NULL,
  other_record_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  other_revision INTEGER NOT NULL,
  similarity REAL NOT NULL,
  rules_version TEXT NOT NULL,
  created_at TEXT NOT NULL
);
