# Hosted chat rehearsal

This is a pre-deploy checklist, not a hosted link. Use the personal GCP project selected by the maintainer. Keep portfolio hosting, DNS and secrets untouched; isolate chat databases, accounts and service identities. Do not provision a billed service until billing is active and the requested monthly project alert is confirmed in the actual billing currency. The alert does not stop spend.

## Homologation first

- Use the intended Cloud Run HTTPS hostname as `APP_ORIGIN` (no trailing slash). Test the default service URL before touching custom DNS. Restrict this smoke test to synthetic accounts and one app instance; no open registration, push or load test.
- Run migrations and account setup once for the isolated database, with a single setup process. Read database credentials from the cloud secret store. For this one-off setup only, set `HOSTED_DEMO_ACCOUNTS_FILE` to a mounted secret file with two or three records containing `username`, `displayName` and a separately generated random `password` of at least 24 base64url characters. A repeated setup with identical credentials is safe; credentials are not overwritten. Never commit or print the file.
- Start the web service without the hosted account secret mounted, and without `SEED_TEST_ACCOUNTS`. Ensure the schema is already applied. Check readiness, login over HTTPS and a valid WebSocket connection. Confirm hosted registration is absent in the UI and remains disabled server-side; confirm localhost still supports local signup.
- In two phone browsers, exchange synthetic messages in both directions. Then disconnect the receiver on Home, send a numbered second message, reconnect and open the chat; confirm one history copy. A history recovery does not establish a live receipt, chime or push. Check that a third account cannot access the history. Restart app before the last reread and verify the existing accounts still work.

## Release receipt

Test the exact feature revision locally before requesting merge to `HML`. Store source tree, successful test run, immutable image digest, schema version and deployed Cloud Run revision in the HML receipt. Do not deploy directly from a feature branch. After the approved `HML` → `main` PR, promote the same digest only if the source tree still matches the HML receipt. A rollback to the previous app revision is safe only when its schema requirements are still satisfied. Do not shut off shared-project billing as a rollback.

For the versioned rollout and hosted full-stack smoke, see [HML deployment](ops/HML.md).
