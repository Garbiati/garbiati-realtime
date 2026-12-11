<!-- Suggested title: <area>: <observable outcome>. Example: chat: verify private replies. GitHub fills the description, not the title. -->

## Change
<!-- What does this PR let a user do? State what is in scope and what is not. -->

## Approved decisions
<!-- Link the versioned spec and list the decision IDs this PR implements. If a decision changed, link its explicit approval. Do not link private material from this public repository. -->

## Acceptance and evidence
<!-- For each applicable criterion: expected result, actual result, and how to reproduce it. Mark anything not run or not applicable with a reason. Never include credentials or message content from real users. -->
- [ ] The intended user flow works in the documented local setup.
- [ ] Relevant access restrictions are verified, including rejection of unauthorized users.
- [ ] Build, TypeScript checks, ESLint, and applicable PostgreSQL integration tests pass.
- [ ] Any manual verification is documented with the environment and the observed result.

<!-- For PR 1: boot with Compose; verify both directions in each pair of three fictional accounts. The third account cannot join, receive events, or open history for that pair. A connection without a valid session is rejected. Offline recovery, fault injection, and scale tests are separate. -->

## Review notes
<!-- Call out risks, required configuration/migrations, limits, and items for human review. If scope, architecture, or dependencies changed, link the approval. -->
