BEGIN;
CREATE TABLE IF NOT EXISTS schema_migrations(version integer PRIMARY KEY);
CREATE TABLE IF NOT EXISTS users(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 username text UNIQUE NOT NULL,
 display_name text NOT NULL,
 password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(
 token_hash text PRIMARY KEY, user_id uuid REFERENCES users(id) ON DELETE CASCADE NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS conversations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 a uuid REFERENCES users(id) NOT NULL, b uuid REFERENCES users(id) NOT NULL,
 last_activity timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(a<b), UNIQUE(a,b)
);
CREATE INDEX IF NOT EXISTS conv_a_sort ON conversations(a,last_activity DESC,id DESC);
CREATE INDEX IF NOT EXISTS conv_b_sort ON conversations(b,last_activity DESC,id DESC);
CREATE TABLE IF NOT EXISTS messages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 conversation_id uuid REFERENCES conversations(id) NOT NULL,
 author_id uuid REFERENCES users(id) NOT NULL,
 send_id uuid NOT NULL, body text NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 delivered_at timestamptz,
 UNIQUE(author_id,send_id)
);
CREATE INDEX IF NOT EXISTS convo_messages_order ON messages(conversation_id,created_at DESC,id DESC);
INSERT INTO schema_migrations(version) VALUES (1) ON CONFLICT DO NOTHING;
COMMIT;
