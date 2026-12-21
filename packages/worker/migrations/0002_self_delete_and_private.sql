-- SHA-256 of the token that lets the author delete this one comment. NULL: no token was issued.
ALTER TABLE comments ADD COLUMN delete_hash TEXT;
-- Set when the author deleted a comment that has replies: name, email and body are gone, the row stays.
ALTER TABLE comments ADD COLUMN deleted_at INTEGER;
-- 'private' is sent to the site owner only and is never part of a public answer, whatever its status.
ALTER TABLE comments ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private'));

CREATE INDEX idx_comments_visibility ON comments (visibility, created_at);
