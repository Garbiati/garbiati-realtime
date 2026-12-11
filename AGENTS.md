# Garbiati Realtime

- Start with the approved PRD 01 and prototype (maintainer workspace) and [local acceptance](LOCAL-DEMO.md).
- Do not implement an unapproved product decision, replace tools, broaden the PR, or change repository governance silently. Surface conflicts and omissions for decision.
- Keep credentials, messages and private account data out of Git and logs. Use synthetic fixtures, bound SQL values and server-side authorization.
- Start feature work from `main`. Integrate through a tested PR into `HML`; promote only reviewed changes with green checks and an up-to-date `HML`. Never push directly to `main`.
- For every PR, link approved decisions, list checks and observed results, explain local reproduction and document a safe rollback.
