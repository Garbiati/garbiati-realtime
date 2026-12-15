BEGIN;
SELECT pg_advisory_xact_lock(30703104);
CREATE TABLE IF NOT EXISTS registration_invites (
 token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
 issuer_id uuid NOT NULL REFERENCES users(id),
 expires_at timestamptz NOT NULL,
 redeemed_at timestamptz
);
CREATE TABLE IF NOT EXISTS invite_issue_daily (
 issuer_id uuid NOT NULL REFERENCES users(id),
 day date NOT NULL,
 issued smallint NOT NULL CHECK (issued BETWEEN 1 AND 5),
 PRIMARY KEY (issuer_id, day)
);
INSERT INTO schema_migrations(version) VALUES (4) ON CONFLICT DO NOTHING;
COMMIT;
