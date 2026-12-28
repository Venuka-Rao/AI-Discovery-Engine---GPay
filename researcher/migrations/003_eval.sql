-- Phase 6 golden-set human labels (local only; never sent to inference).
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS human_labels (
  set_id TEXT NOT NULL,
  record_id TEXT NOT NULL,
  reviewer TEXT NOT NULL DEFAULT 'blind_reviewer',
  relevance TEXT,
  primary_theme TEXT,
  sentiment TEXT,
  user_role TEXT,
  settlement_status TEXT,
  settlement_timing TEXT,
  notes TEXT,
  uncertainty_flags TEXT,
  prior_exposure INTEGER NOT NULL DEFAULT 0,
  locked_at TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (set_id, record_id, reviewer)
);

CREATE INDEX IF NOT EXISTS idx_human_labels_set ON human_labels(set_id, locked_at);