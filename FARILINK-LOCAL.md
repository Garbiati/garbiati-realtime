# PRD 01 addendum: Firelink Home and avatars

The Shrine is a responsive Home-only scene. The six original characters appear only as selectable profile portraits. The private chat, message history, and presence rules are unchanged. No full-body figures, shared room, animation, or game files are included.

## Isolated local review

```sh
docker compose -p garbiati-farilink-review -f compose.yaml -f compose.review.yaml up --build --wait
```

Use http://localhost:4189, separate from the default local demo. Sign up with a synthetic account (at least six password characters). Open **Change avatar**, pick a different portrait, and save. Reload or sign in as the same account in a second browser profile to verify persistence. To verify another person's portrait, create a second synthetic account in a separate browser profile. The background should appear only on Home, and the portrait must disappear into readable initials if its image is unavailable.

Schema version 3 adds one catalog value to each user. It retains user/session/message IDs and does not require resetting an existing database. To roll back the app, revert the release and leave this additive column in place; do not delete volumes or undo the migration. Removing the column would discard choices.

## Asset delivery

One responsive AVIF/WebP background on Home; locally served WebP portraits from a fixed catalog. Versioned URLs are immutable; increment the asset version for any future byte change. The browser does not request all six portraits until the picker is open. No production runtime dependency was added.
