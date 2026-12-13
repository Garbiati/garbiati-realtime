# PRD 01 addendum · HML invitations

A guest needs a fresh invitation link to register on the hosted HML URL. From the test issuer account, choose **Generate invite**, then **Copy link**. The guest opens the link, chooses a username and password, and signs in automatically. A used or expired link cannot create an account. Invites expire after 24 hours, with up to five issues per issuer per UTC day. A taken username does not consume the invite. Production and other hosted URLs do not enable this feature; local demo signup still works.

To enable the feature on HML, set the GitHub `hml` environment variable `HML_INVITE_ISSUER` to the designated existing synthetic username. It is empty by default; no registration is enabled by merely merging code. Rollout uses the existing Cloud SQL database with additive migration 004. Roll back by restoring the previous app revision; do not remove the tables or reset the database.

The shared URL uses a fragment; the app removes it from the address bar when read and only sends the token in the signup body. The database stores the token hash, not the link. The server verifies the authenticated issuer, uses a database quota for issuance, and enforces one use atomically with account and session creation. Hosted redemption has a bounded process-level attempt budget before expensive verification. The raw forwarded IP header is not trusted and is not an account identity. A per-client edge limit may be added later, after the proxy boundary is verified. This is not a protection against volumetric traffic.

Run `test/invites.mjs` against an isolated loopback stack configured with a synthetic HTTPS HML origin and disposable credentials. Never print real invitations, credentials, or request bodies.

## PRD 01 final acceptance

Use the public HTTPS HML origin and two independent browsers on different networks. Confirm the sign-in page and browser title show Farilink Community, with no GR monogram or Local Demo label. Sign in as the issuer, generate one invitation, and open it as the guest. Create a distinct account, confirm both users appear online, exchange a private message in each direction, and reopen the conversation to confirm the same history without duplicates. Record the deployed SHA and the result without publishing the invitation, test passwords, or private message text. Only after this acceptance should the exact tested version be considered for production and release tag v0.1.

## Build label

The sidebar shows the deployment label, not the Git release tag. HML defaults to the series `0.1`, optionally set by the environment variable `HML_RELEASE_BASE`. The GitHub workflow sends `<major>.<minor>.<run number>.<attempt>` with channel `HML`, records it in the release receipt and leaves rolled-back revisions with their original labels. Failed runs may leave gaps. Local runs without release metadata show `Local build`. Production, when configured separately, can set runtime metadata without rebuilding the image; HML settings do not enable or deploy anything in production.
