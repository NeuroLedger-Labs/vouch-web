# vouch-web

Dashboard for **Vouch** (milestone escrow + portable reputation). Part of the stack: `vouch-api` · [`vouch-web`](.) · `vouch-contracts`.

No build step, no dependencies: plain ES modules and one CSS file.

## Run

```bash
cd ../vouch-api && VOUCH_SECRET=<16+ chars> VOUCH_DEV_AUTH=1 VOUCH_WEB_DIR=../vouch-web npm start
# open http://127.0.0.1:8788 → Connection → "act as address" (any G… address, dev mode only)
```

## What it does

- **Escrows**: your escrows with status, totals and progress; **New escrow** with a milestone editor (`Design, 150` per line, exact decimal parsing — no floating point).
- **Detail**: milestones with the right buttons per role (submit work · approve & pay · claim after review window · dispute · cancel · settle expired dispute · rate). Buttons come from the API's `/actions`, so the UI never duplicates business rules.
- **Reputation** lookup: star average, completed, disputed, volume.
- Safe by construction: all server/user data rendered as text (never HTML), strict CSP, credentials in `sessionStorage`, optimistic-concurrency (`If-Match`) and idempotency keys on every action.
- Accessible: skip link, labels, focus rings, light/dark, reduced-motion.

## Not built yet (open for contributors)

- **Wallet login with Freighter**: call `signMessage` on the API's challenge and exchange for a token (the API side is done and tested).
- Signing and submitting the on-chain transactions from the browser.
- i18n, mobile polish, arbiter console.

## Develop

`npm test` (formatting, parsing, API client). The UI was smoke-tested in headless Chrome against a live API: list, detail with role-based buttons, an approve click that really pays, and a hostile milestone title that stays inert text.

Apache-2.0
