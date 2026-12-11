# PRD 01 · Local chat

## Run on a Mac with Docker Compose

Start your Docker engine (for example, Colima or Docker Desktop). From the repository root, verify that `docker info` succeeds and run:

```sh
docker compose up --build --wait
```

Then open **http://localhost:4173** (use that exact host). Choose **Sign up**,
pick a username and password with at least six characters, confirm it and
enter the chat. Password and confirmation can be shown or hidden independently.
No credentials file or email is needed. For manual testing, create a second
account in a different browser profile.

Existing accounts and chats remain in the database. An existing username
cannot be registered again; use the original login or choose a different username.

### Rebuild automatically after source changes

To start the app and watch it, run `docker compose up --build --watch` and
leave that terminal open. If it is already running, use
`docker compose watch --no-up app` instead. A `git pull --ff-only` in a second
terminal can update watched files; Compose rebuilds only the app container.
PostgreSQL and its data volumes stay in place. Refresh the browser after the
app is ready again. This does not pull Git changes or deploy anything by itself.
Restart Compose explicitly when changing `compose.yaml`.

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
groups, voice messages, read receipts, deployment, or real-world load claims.

Compose creates a private random PostgreSQL password in a named volume; no
manual .env is required. Unit tests: `npm test`.

`npm ci && npm run test:compose` first verifies signup against an empty local
Compose stack, then pre-creates Alessandro, Bruno and Cristiano only in that
disposable database and runs the four-profile browser proof. Use Node 24 and
Chrome; set `CHROMIUM_BIN` if the browser is not detected. Stop any local demo
using port 4173 first; the script does not stop other projects or remove any
volumes other than those it created. Reports in `test-results` contain no passwords.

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

## Composer polish

The emoji picker inserts a character in the draft without sending. The paperclip
accepts one JPG, PNG, WebP or PDF up to 5 MiB. Files use private HTTP upload and
download; the live event carries message metadata, not the file. Only conversation
participants can download. An unsuccessful upload keeps the message and file
available for retry; the same send ID will not create a duplicate.

The first incoming live message outside the open conversation shows a New badge.
It may play a chime while that page stays open, once an interaction allows sound.
More messages in that conversation are silent until it is opened. Badges are
local to the app session; this is not push delivery or a read receipt. No audio
recording or calls are included.

Use **Home** above the People list to close a conversation without signing out
or discarding a draft. For the manual sound check, leave the receiving profile
on Home after clicking in the app, then switch to the other profile and send.

### Emoji and inline photos

The picker uses native glyphs and [Unicode Emoji 17.0 test data](https://www.unicode.org/Public/17.0.0/emoji/emoji-test.txt), with names and groups from the fully-qualified entries. See the [Unicode license](app/public/assets/emoji-license.txt). Photos appear in a fixed-size preview fetched only when visible. This reuses the stored original, not a separately compressed thumbnail. The original download is still available for conversation participants; PDFs are downloads only.
