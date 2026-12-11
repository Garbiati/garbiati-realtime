# PRD 01: release readiness

Approved source: PRD 01 in the maintainer workspace.
This is an audit of the working copy, not an approval to publish it.

| Requirement | Evidence / remaining work |
|---|---|
| Strict TypeScript front and back, one lockfile, distinct modules | `npm run typecheck` checks both workspaces. Server has typed Identity, Conversations and Presence entries and shared wire types. |
| Build, lint, and real database/browser checks | Build and lint pass locally. 15 browser checks, 2 unit tests and 3 PostgreSQL regressions pass in a clean cloud database. Workflow and PR template are in source; GitHub execution and required branch rules are not enabled here. |
| Fresh Compose start, repeatable startup | Compose configuration validated. Cloud regression verified restart and repeat setup. A real container-engine build and cold start still need CI and Mac verification. |
| Browser acceptance from the public release | Not executed. Publish a review branch only when authorized; target HML, verify checks and approval, then promote to main. Clone main on the Mac to time the test. |
| Remaining choices from the board | Confirm supported version pins, front bundler/CSS Modules and PostgreSQL driver before treating preview choices as approved. Presence/event names, cursor tie-breaker, text/page limits and log retention are not promoted to product requirements by this patch. |

The existing `psql` adapter binds data as values, but starts a process per query.
Do not claim benchmark readiness from this test. The frontend currently preserves
the approved layout and artwork but does not implement CSS Modules. Only the
browser scenarios exercised by the tests were verified; the prototype is not an
automatic screenshot comparison.

Mac scorecard: source and commit, steps to first message, elapsed time to first
message and automated test report, first blocker and category. Do not count the
cloud run as the Mac run.
