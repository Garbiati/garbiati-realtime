# HML: the real application

HML runs the React frontend, Fastify API, authenticated Socket.IO and durable
PostgreSQL. It is not a static preview. This is one Cloud Run service and one
separate Cloud SQL database, with no Kubernetes/Helm, custom DNS, production,
PWA, push, public signup or portfolio changes. It uses one app instance for the
single-instance live-message mechanism; this is not a load test.

## Promote an approved change

1. Work from `main`, test the exact feature commit locally, and get maintainer
   approval before the PR to `HML` is merged. Verify the integrated result.
2. Merging into `HML` makes GitHub run the existing test suite on the exact
   new HML commit. After CI, approve **Deploy HML** in GitHub's protected
   **hml** environment to build/push one image and deploy its digest.
   Nothing triggers on `main` or a feature branch. Once this workflow exists
   on the default branch, **Run workflow** with `HML` is also available for a
   new run on demand; before that use the pending push run or its rerun.
3. The pipeline updates/runs the migration job once, starts a tagged revision
   with no regular HML traffic, checks its image and health, then switches HML
   to it. It checks health on the canonical URL and publishes a receipt
   (commit, tree, digest, revision and URL). It rejects an outdated HML commit.
4. Run the three-account smoke below on the canonical URL, then test on the
   two devices. Health is a deployment check, not an acceptance result.

Use a protected GitHub **hml** environment: only branch `HML`, require
maintainer review before any merge into HML, and prevent bypass if available.
For a solo maintainer, do not enable self-review prevention unless there is
another eligible deployment reviewer. The GitHub environment gate is separate
from his local feature approval. Don't test or approve against the tag URL:
the app uses the canonical `APP_ORIGIN` for writes and WebSockets.

## One-time operator setup

Confirm project, region, cost and budget rules before provisioning anything.
Make the GCP resources below in the **intended personal project** and **HML
region**. Leave existing resources, billing and DNS untouched.

- Dedicated Docker Artifact Registry repository ending in `-hml`. Cloud SQL
  PostgreSQL 17 instance ending in `-hml`, database and database user
  `chat_hml`, a scoped password secret `garbiati-chat-hml-db-password` and
  a separate JSON account seed secret `garbiati-chat-hml-accounts`. Do not add
  authorized network IP ranges for the database. The service and jobs connect
  through the Cloud SQL attachment (Unix socket), not a public PostgreSQL port.
- Separate service accounts `garbiati-chat-hml`, `garbiati-chat-hml-setup`,
  `garbiati-chat-hml-seed`, and a CI deploy identity. The first runs the
  application, the second migrations, the third seeds test accounts once.
  Give only those runtime identities Cloud SQL Client and Secret Accessor on
  the database password; give **only the seed identity** access to the seed
  secret. Never grant the CI identity access to this accounts file or the seed
  identity. Provision two or three fake users as described in
  [Hosted rehearsal](../HOSTED-DEMO.md); use three for isolation testing. Keep
  the same seed secret until bootstrap has run successfully.
- Build/publish needs Artifact Registry Writer on the HML image repository.
  Give CI Run Developer on the HML service and migration job once those
  exist, and Run Invoker on the migration job if needed. The script also
  reads the project number, HML service and job lists and revision status:
  grant the corresponding project-level metadata read permissions
  (`resourcemanager.projects.get`, plus Cloud Run Viewer on the project).
  Grant Service Account User **only** on the two app and migration runtime
  identities, never on the seed identity. Initial resource creation and
  enabling unauthenticated invocation are operator-only. Do not generate IAM
  keys or use project Editor for deployment.
- Configure GitHub Actions OIDC using a Google Workload Identity provider that
  maps repository IDs and subject. Provider attribute conditions must require
  the exact numeric GitHub repository ID and owner ID, `refs/heads/HML`,
  and subject `repo:Garbiati/garbiati-realtime:environment:hml` (case-sensitive
  as actually emitted). Restrict `roles/iam.workloadIdentityUser` on the CI
  deploy identity to that repository's federation principal. Permissions for
  pull request test jobs are read-only; they never request cloud identity.
- Enable required APIs in the project: Cloud Run, Artifact Registry, Cloud
  SQL Admin, Secret Manager, IAM Credentials and Security Token Service.
  Use enabled secret version numbers, not `latest`. Configure these **hml
  environment variables** in GitHub (no credentials):
  `HML_PROJECT`, `HML_PROJECT_NUMBER`, `HML_REGION`,
  `HML_ARTIFACT_REPO`, `HML_SQL_INSTANCE`, `HML_DB_SECRET_VERSION`,
  `HML_WIF_PROVIDER` (full provider resource) and `HML_DEPLOY_IDENTITY`
  (email). Keep the same project, repository, database and canonical URL
  across deploys. The canonical URL is
  `https://garbiati-chat-hml-PROJECT_NUMBER.REGION.run.app`; no custom
  domain is required.
- Bootstrap only from a clean checkout of the exact approved remote `HML` tip, with
  `gcloud` authenticated to the intended personal account, Docker Buildx
  and `jq`. Export the first six environment variables above along with
  `HML_ACCOUNTS_SECRET_VERSION`, then run:

  ```sh
  ops/deploy-hml.sh --bootstrap
  ```

  This builds and pins an image, seeds the database in a temporary private
  Cloud Run Job, removes that Job, applies migrations, and starts the HML
  service as **private** and tests the canonical health URL using the
  operator identity token. The operator needs permission to invoke the HML
  service. The application identity never sees the seed file. After reviewing
  the receipt and confirming HML is allowed to go online, explicitly allow
  unauthenticated Cloud Run invocation on **this HML service only**, then
  test the three accounts. The internet reaches only the app login. Never
  change project-wide public access policy if invocation is blocked. If
  bootstrap stops after resource creation,
  inspect the existing job and service before retrying; the script refuses to
  replace an existing service or existing migration job in bootstrap mode.
  Never reset the database as a deploy or recovery step.

## Verify a release, and roll back if needed

Use a local file containing only HML synthetic seed accounts. Never paste it
into chat history, a CI secret, an issue, or the repo. Use the same file format
the seed job consumes; run Node.js 24 and keep the file permission-restricted:

```sh
APP_ORIGIN='https://HML_CANONICAL_ORIGIN' \
HOSTED_DEMO_ACCOUNTS_FILE='/path/to/private-hml-accounts.json' \
node test/hosted-smoke.mjs
```

The smoke creates two **synthetic** messages, checks secure session cookies,
confirms live delivery in both directions, reads them back from PostgreSQL
and verifies that a third account cannot read the private history or receive
the live messages. It does not print credentials. For persistence across
releases, set `HOSTED_SMOKE_RECEIPT_FILE` to a private local path and reuse
it just after each deploy. This file contains only smoke IDs; if more than
eight newer messages have been sent, verify older history manually. Verify
mobile behavior on the two intended devices. No real personal data.

If a candidate fails before promotion, keep traffic on the prior revision.
Remove any failed candidate tag after inspection. If the canonical check
fails after promotion, the script attempts to restore the prior traffic.
For manual rollback, verify database compatibility and use the prior revision
in the release receipt:

```sh
gcloud run services update-traffic garbiati-chat-hml --project "$HML_PROJECT" \
  --region "$HML_REGION" --to-revisions "$PREVIOUS_REVISION=100"
```

Changing traffic does not undo database migrations. Do not touch shared
project billing, site or domain as part of release rollback.
