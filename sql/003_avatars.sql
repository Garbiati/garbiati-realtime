BEGIN;
SELECT pg_advisory_xact_lock(30703103);
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_id text NOT NULL DEFAULT
 (ARRAY['scout','smith','healer','scholar','warden','minstrel'])[1 + floor(random() * 6)::int]
 CHECK (avatar_id IN ('scout','smith','healer','scholar','warden','minstrel'));
INSERT INTO schema_migrations(version) VALUES (3) ON CONFLICT DO NOTHING;
COMMIT;
