BEGIN;
CREATE TABLE IF NOT EXISTS message_attachments (
 message_id uuid PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
 file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 180),
 mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
 sha256 text NOT NULL,
 file_bytes bytea NOT NULL CHECK (octet_length(file_bytes) BETWEEN 1 AND 5242880)
);
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_body_check;
ALTER TABLE messages ADD CONSTRAINT messages_body_check CHECK (length(body) <= 4000);
INSERT INTO schema_migrations(version) VALUES (2) ON CONFLICT DO NOTHING;
COMMIT;
