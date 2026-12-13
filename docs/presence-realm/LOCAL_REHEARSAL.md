# Gate 8 rehearsal · 13 December 2026

**Internal fixture only.** No authorised staging target was supplied. All writes use isolated local stores. Leave Gate 8 and Gate 9 open. The proof folder is C:/Dev/artifacts/presence-world-proof-2026-12-13. Preserve the original audit beside it.

## Repeat on this machine

Use Node 24.12.0 and Python 3.12.10. The isolated venv uses flora-fauna/backend/requirements.txt, including Marshmallow 3.21.3. Both npm packages use their own locks. Playwright 1.59.1 comes from presence-app. Install the exact matching browser builds if absent. Diagnostics use a separate dev-only lock in the evidence folder. No hosted credentials or live email route are needed.

```powershell
Set-Location C:/Dev/presence-realm-upgrade/presence-app/runtimes/realm
$e='C:/Dev/artifacts/presence-world-proof-2026-12-13'
$env:PATH="$e/venv/Scripts;"+$env:PATH
$env:PLAYWRIGHT_MODULE=(Resolve-Path ../../node_modules/playwright).Path
$env:PLAYWRIGHT_BROWSERS_PATH="$HOME/AppData/Local/ms-playwright"
$env:AXE_MODULE="$e/diagnostics/node_modules/@axe-core/playwright"
$env:NEXT_TELEMETRY_DISABLED='1'
python scripts/manifest.py verify
npm.cmd run build
$run=Join-Path $e ([guid]::NewGuid().ToString())
$env:REALM_EVIDENCE="$run/world"
python -W ignore tests/launch-pilot.py --studio
$env:REALM_EVIDENCE="$run/floor"
python -W ignore tests/launch-pilot.py --studio --fallback
python tests/backup-proof.py
python tests/server-restart-proof.py --repeat
python -W ignore tests/launch-pilot.py --demo
```

The last command prints a temporary loopback origin and stops after one hour. Append /?lot=doltone. Use fictional inputs only. The visitor link has no Studio credential or management route. Ending the session discards the fixture. The standard realm CLI has no destination configured.

## What crosses the boundary

1. The fixture starts two owners through the existing beta path. The first saves two links in a private draft, reloads them through another client and explicitly invokes the existing owner publish endpoint. The published view includes only the visible link. A later draft-only update fails and the public links are compared again. The other owner's private control returns 404 publicly and has an unchanged draft and empty inbox.
2. The bound pilot is the public node with slug hyde-park-proof, its exact local ID and owner. The disposable gateway rechecks that identity and public visibility on submission. The realm sends only the viewing request through its own same-origin adapter. It does not accept visitor routing instructions. The admin setup preview, owner link edition and realm design have separate lifecycles. No owner DNA, visual layout, media or publication event synchronises the ballroom. The local mapping selects the destination only.
3. Use Request a walkthrough in the room or labelled plan. Confirm a single 201 and a stored fallback receipt. Delivery is disabled. The real Flask record appears in Studio under Viewings. Mark replied is a synthetic status transition. Reload, verify operator visibility and confirm the unrelated owner cannot read or change it. The local Studio session uses the E2E sign-in fixture and scoped synthetic Flask credentials. No real identity provider, mail delivery, booking or payment is involved.
4. Verify one owner notification, zero rows for the second pilot and no visitor address in public data. Unpublish through the existing owner route. Public read and submission then return 404 and the owner retains the original enquiry. Stop immediately on any unexpected successful access.

## Support and rollback

- A 422 allows correction. A 429 requires waiting. On unknown completion, check the scoped inbox before resubmitting. The page prevents a second send on an ambiguous response. There is no durable idempotency guarantee across reload or a new device. The simulated 422 and 504 follow one real capture.
- Escalate suspected misrouting to the operator. Stop the local process, record build, timestamp, route class, status and counts. Never copy body content, tokens, live inbox rows or guest details into logs. Retain controlled evidence only. The operator should reconcile fallback delivery against the retained record and obtain approval before any outbound contact.
- For bad geometry, use the existing private undo or saved layout. Check public revision independently. Only an authorised human may direct any real publication or rollback. The backup test exercises SQLite online backup, integrity, an isolated same-origin restart and exact replay. A different port rejects the old session. World backup does not back up Flask or hosted identity. Never copy production sessions to a rehearsal.
- For lost events, update from a fresh authorised snapshot and verify one avatar per remote user. The repeat test disconnects before each write, kills the process and verifies the new state and exact retry twenty times. There is no per-event replay proof.

## Authority decision before hosting

November rev 2, C:/Dev/artifacts/presence-mvp-implementation-contract-2026-11-20/IMPLEMENTATION_CONTRACT.md sections A, B.5 and D.3, assigns durable grants, actor mapping, world state, history and ballots to Falak with tenant and realm constraints and a durable ordered Postgres feed. Its server is a transport. Generic graph writes must not mutate governed records.

Today server/server.mjs and store.mjs maintain SQLite revisions, receipts and sessions and emit HTTP event streams. The optional ANU adapter checks the upstream owner. The local editor invitation is only a fixture. Snapshot recovery, rejection of stale writes and a 20-writer local race do not establish Falak enforcement, a denial audit, ordered replay or multi-host safety.

**Required decision** — the product and platform owners must confirm whether November rev 2 remains binding for the first hosted shared pilot. If retained, keep the renderer and prove the required authority through a separately authorised integration. Any proposed exception needs explicit scope, permission semantics and recovery requirements before hosting. Keep a single durable authority. No migration, new engine or second writer was introduced.

Before hosted approval repeat the eligible and ineligible pair with approved content and routes, real scoped sessions and revoke, a controlled mail sink, pre/post public comparisons, privacy review, denial logging, clean restore, retention and support ownership. Verify physical devices, network failures, moderation and the load ceiling separately. No production rollout is implied.
