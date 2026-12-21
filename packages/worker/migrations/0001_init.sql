CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  page TEXT NOT NULL,
  parent_id TEXT REFERENCES comments (id) ON DELETE CASCADE,
  reply_to_id TEXT,
  depth INTEGER NOT NULL DEFAULT 0,
  name TEXT,
  email TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  likes INTEGER NOT NULL DEFAULT 0,
  locale TEXT,
  ip_hash TEXT,
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER
);

CREATE INDEX idx_comments_page ON comments (page, status, created_at);
CREATE INDEX idx_comments_status ON comments (status, created_at);
CREATE INDEX idx_comments_parent ON comments (parent_id);

CREATE TABLE likes (
  comment_id TEXT NOT NULL REFERENCES comments (id) ON DELETE CASCADE,
  voter TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (comment_id, voter)
);
