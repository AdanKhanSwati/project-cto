CREATE TABLE IF NOT EXISTS guardian_events (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL,
 project_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('rule-approved','assessment','incident','decision')),
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(project_id,owner_id) REFERENCES projects(id,owner_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS guardian_events_scope ON guardian_events(owner_id,project_id,created_at);
