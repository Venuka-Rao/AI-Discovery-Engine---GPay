-- Phase 4A batch processing tables. Baseline research.sqlite remains untouched.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS analysis_runs (
  run_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL, -- mock | live
  status TEXT NOT NULL, -- pending | running | paused | completed | cancelled | failed
  prompt_version TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  model TEXT NOT NULL,
  settings_digest TEXT NOT NULL,
  fixture_label TEXT, -- synthetic | null
  limit_n INTEGER,
  batch_size INTEGER NOT NULL DEFAULT 1,
  max_retries INTEGER NOT NULL DEFAULT 3,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  paused_at TEXT,
  cancelled_at TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS jobs (
  job_id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES analysis_runs(run_id),
  record_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  state TEXT NOT NULL,
  -- pending | running | completed | cached | skipped | failed | deferred | review | privacy_hold
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  lease_until TEXT,
  cache_key TEXT,
  error_code TEXT,
  error_detail TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  result_kind TEXT, -- mock | live | cached | none
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (run_id, record_id, revision)
);

CREATE INDEX IF NOT EXISTS idx_jobs_run_state ON jobs(run_id, state);
CREATE INDEX IF NOT EXISTS idx_jobs_cache ON jobs(cache_key);

CREATE TABLE IF NOT EXISTS analysis_results (
  analysis_id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES analysis_runs(run_id),
  job_id INTEGER NOT NULL REFERENCES jobs(job_id),
  record_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  cache_key TEXT NOT NULL,
  validated_json TEXT NOT NULL,
  validation_status TEXT NOT NULL, -- ok | quarantined
  model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 1,
  is_mock INTEGER NOT NULL DEFAULT 1,
  reportable INTEGER NOT NULL DEFAULT 0, -- mock/synthetic never reportable as real evidence
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_results_job ON analysis_results(job_id);

CREATE TABLE IF NOT EXISTS result_cache (
  cache_key TEXT PRIMARY KEY,
  text_digest TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  settings_digest TEXT NOT NULL,
  validated_json TEXT NOT NULL,
  is_mock INTEGER NOT NULL DEFAULT 1,
  is_synthetic INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quota_config (
  config_id INTEGER PRIMARY KEY CHECK (config_id = 1),
  requests_per_minute INTEGER NOT NULL DEFAULT 30,
  requests_per_day INTEGER NOT NULL DEFAULT 80,
  tokens_per_minute INTEGER NOT NULL DEFAULT 60000,
  tokens_per_day INTEGER NOT NULL DEFAULT 200000,
  max_records_per_run INTEGER NOT NULL DEFAULT 100,
  max_retries INTEGER NOT NULL DEFAULT 3,
  reserved_eval INTEGER NOT NULL DEFAULT 20,
  reserved_demo INTEGER NOT NULL DEFAULT 10,
  free_quota_verified INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quota_ledger (
  ledger_id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL, -- YYYY-MM-DD UTC
  requests INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  mock_requests INTEGER NOT NULL DEFAULT 0,
  UNIQUE(day)
);

CREATE TABLE IF NOT EXISTS run_events (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approval_events (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  action TEXT NOT NULL, -- approve | revoke | deny | hold
  sanitised_text_digest TEXT NOT NULL,
  actor TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL
);
