CREATE TABLE IF NOT EXISTS comments (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 parent_id INTEGER REFERENCES comments(id),
 scope TEXT NOT NULL CHECK(scope IN ('general','video','timestamp')),
 video_id TEXT,
 seconds INTEGER,
 lang TEXT NOT NULL CHECK(lang IN ('fa','ar','ur','en')),
 name TEXT NOT NULL DEFAULT '',
 country TEXT,
 body TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','hidden')),
 moderator INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS comments_status_id ON comments(status,id);
CREATE INDEX IF NOT EXISTS comments_video_id ON comments(video_id,status,id);
CREATE INDEX IF NOT EXISTS comments_parent ON comments(parent_id);
CREATE TABLE IF NOT EXISTS rate_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rate_expires ON rate_limits(expires);
