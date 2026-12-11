# PRD 01 · Local chat

## Run on a Mac with Docker Compose

Start your Docker engine (for example, Colima or Docker Desktop). From the repository root, verify that `docker info` succeeds and run:

```sh
docker compose up --build --wait
```

Then open **http://localhost:4173** (use that exact host). Account names are
`alessandro`, `bruno`, and `cristiano`; passwords are generated on first setup
and available in **.local/demo-accounts.json**. There are no default passwords.

Use separate browser profiles or independent browser contexts. For the first
test, sign into Bruno, Cristiano, and two profiles of Alessandro. Open the
Bruno–Alessandro chat in both Alessandro profiles and send from Bruno.
Both should receive it; Cristiano cannot read that conversation. Reopen to
see one copy in the stored history. Separate private pairs can also talk.

Stop without deleting data:

```sh
docker compose down
```

A normal restart retains the volume, credentials and history. Do not run a
volume reset unless you intend to discard the demo database. Don't copy
the unversioned .local folder or distribute the credentials. Docker Compose
binds the web application only to localhost and doesn't publish PostgreSQL.

## Design and scope

The desktop UI follows the approved PRD 01 prototype.
Typography is Cinzel and Inter (license files in app/public/assets).
Background: [The Gothic Arch, Giovanni Battista Piranesi](https://www.metmuseum.org/art/collection/search/362798), public domain, The Metropolitan Museum of Art.

The demo uses real Fastify, Socket.IO and PostgreSQL 17. It uses the
`psql` client shipped with PostgreSQL and actual bound values (extended query
protocol) rather than adding a new database dependency without a decision.
This local adapter is not a benchmark implementation. No public signup,
groups, attachments, read receipts, deployment, or real-world load claims.

Compose creates a private random PostgreSQL password in a named volume; no manual .env is required. For the browser test use Node 24 and Chrome. Unit tests: `npm test`. Browser verification:
when the service is ready and Chromium plus the local credentials are available,
run `npm run test:e2e`. Set `CHROMIUM_BIN` for a nondefault browser binary;
set `DEMO_CREDENTIALS` when testing a different test database. The test starts its own four isolated browser sessions; they are separate from your manual login windows. Do not point the
browser test at a production account or a shared database. Reports are written
to test-results and don't contain passwords. The cloud harness uses a clean,
isolated test database and is not required to run on a Mac.

From a clean checkout, `npm ci && npm run test:compose` starts an isolated Compose project and runs the four-profile browser proof. Stop any local demo using port 4173 first; the script does not stop other projects. The Compose test drops only its disposable volumes.

## Review the implementation

- `server.ts`: application entrypoint; `backend/identity`, `backend/conversations`
  and `backend/presence`: session, HTTP conversation and real-time module entries.
- `shared/chat-contract.ts`: shared wire types, without business rules.
- `db.ts` and `sql/001_chat.sql`: SQL binding, schema and indexes. The
  preview uses one `psql` subprocess per query; do not use it as a scale baseline.
- `app/client.ts`: UI and browser state. `npm run build` checks the server and
  builds the browser assets as separate npm workspaces with one root lockfile.
- `test/e2e.mjs` and `test/regression-local.mjs`: browser and persistence evidence.
  `npm run typecheck`, `npm run lint` and the checks under `.github/workflows`
  are required for promotion; the checked-in workflow does not itself enable branch protection.
