# Firelink Community 0.1 alpha · initial account

For the Garbiati-hosted alpha, start with a new production database and a distinct HTTPS service and identities. Never copy HML data or fixture accounts to production. The installation operator chooses the initial username and display name. The user ID is the existing random UUID.

- In the initial setup job, set `FARILINK_RELEASE_CHANNEL=Production`, `APP_ORIGIN` to the canonical production Cloud Run URL, and `FARILINK_INVITE_ISSUER` to the chosen normalized username. Optionally set `FIRELINK_PROD_OWNER_DISPLAY_NAME`.
- Mount the initial password from Secret Manager in the setup job, as the file named by `FIRELINK_PROD_BOOTSTRAP_PASSWORD_FILE`. Use a strong random 24–128 character URL-safe credential. Never put the value in Git, logs, or chat. Mount the password only in the temporary setup job, not in the web service or routine migration job.
- The setup inserts the owner only when the user table is empty. Rerunning with the same credential does not recreate or reset the owner. An existing account with different credentials is not changed. Do not use the production bootstrap on HML.
- The web service takes the same channel, origin and issuer, plus `FARILINK_BUILD_VERSION=0.1.0`. It will not start in production mode without the designated account. Keep signup invite-only; regular users cannot issue invitations. Invite rights use the configured initial account in the alpha. A later release can move the permission to the Admin role; do not transfer the permission just by changing runtime configuration.
- Local demo setup and HML fixture rules are unchanged. Other hosting origins are not enabled by this change. Infrastructure, live verification, a production deploy, and the GitHub prerelease are separate steps.

Verify the bootstrap, repeat behavior, invite-only signup, invitation permissions and secure cookie without touching HML or production:

```sh
sh test/production-bootstrap.sh
```
