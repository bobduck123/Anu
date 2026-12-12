# Running the local Presence realm

Use Node 24 with its built-in SQLite driver, Python 3.12 or later and the Marshmallow version installed for the ANU backend. The Git checkout must include `flora-fauna/backend/app/services/presence_experience_manifest.py`. The normal server startup imports that owning validator. The local runtime requires no AI service.

From `presence-app/runtimes/realm` run these commands.

```powershell
npm ci
python scripts/manifest.py verify
npm run build
npm start
```

Open `http://127.0.0.1:4398/` for a public visitor session. The console prints a second URL for local designers. Its fragment contains an operator invitation. Each browser receiving the invitation establishes its own edit session. A second browser profile or private window creates a separate actor. The same session reconnects after a refresh. Signing out uses `DELETE /api/session`. The server binds to loopback.

### Approving the local Doltone walkthrough

The installed public lot is `doltone`. Authorized designers open `doltone-design` for a separate private working copy with its own live collaborators, revision, undo history and snapshots. When upgrading an existing local database, the private lot starts from the current public configuration and preserves the original edition and edits. Visitors cannot discover or connect to the private lot.

Only the private lot accepts authoring commands. Its response includes the current public revision. An authorized designer can submit `POST /api/worlds/doltone-design/promote` with `{action:"approve", requestId, expectedRevision, expectedPublicRevision}`. The runtime verifies both revisions and atomically copies the private environment and entities into the registered public walkthrough. Public identity, access settings and capability configuration come from the installation. A successful approval updates connected visitors. A retry with the same request ID returns its receipt. The designer can use `action:"revert"` with fresh revisions to return to the preceding public edition. Each approval or reversal records actor, target, source revision, public revision and time in SQLite. The private design survives a reversal. This approval affects this local walkthrough only.

SQLite stores edits, per-world revisions, saved configurations, a bounded undo history, idempotency receipts and hashed local fixture sessions in `.local/realm.sqlite`. The browser receives an HttpOnly, SameSite=Strict cookie. Avatars, live voice signalling and ANU access tokens stay in memory. A restart clears peers and asks an ANU user to authenticate again. Returning local fixture sessions last seven days. Runtime pose and voice addresses never enter scene snapshots.

Optional startup arguments let two copies run with independent state.

```powershell
node server/cli.mjs --port 4400 --db ./.local/review.sqlite --worlds ./worlds --static ./dist
```

For an isolated install, point `--worlds` to a directory containing a subset of the reviewed seed JSON documents. Put the database outside the static directory. A deliberate scene-seed change requires a new verified packet and a fresh database or an explicit state migration. A digest mismatch on an existing database stops startup and preserves previous edits. To roll back locally, stop the server and select the previous checkout with its matching database. For a backup, stop the service before copying the database and any adjacent SQLite WAL/SHM files.

## ANU owner mode

The installation can use the existing ANU JWT validation and owner-node policy. Configure `REALM_ANU_ORIGIN` with the ANU origin and `REALM_ANU_NODES` with an operator-reviewed map of lot IDs to real Presence node IDs. The numbers below illustrate the JSON format. Verify the mapping against the selected ANU development database before use.

```powershell
$env:REALM_ANU_ORIGIN = 'http://127.0.0.1:5000'
$env:REALM_ANU_NODES = '{"doltone":81,"signal-room":82}'
npm start
```

An authenticated client posts `{}` to `/api/session` with its ANU bearer in the Authorization header. The realm reads the actor ID from `GET /api/profiles/me`. Every design mutation checks the caller against `GET /api/presence/owner/nodes/<operator-mapped-id>`. An unreachable service or an unmapped lot denies the edit. Only the scoped actor ID, display alias and effective permissions reach other runtime surfaces. Configure only trusted HTTPS or loopback ANU origins. The local fixture invite is disabled in this mode.

The proof below starts the real Flask app with in-memory SQLite, existing source-owned synthetic identity fixtures, and two authenticated users. It exercises the realm and ANU over HTTP. The profile and node ownership checks run on ANU. Production services, grants and published Presences are outside this local installation.

## Installing a scene

`contracts/registry.json` is the trusted installation list. Each lot maps to an allowed realm, a local room ID, an owner tenant and a seed revision. The two default installations use synthetic IDs. A normal startup resolves the checked-in `contracts/<lot>.draft.json`, verifies the existing Presence v1 digest with the repository validator, checks the local scene module and version, restricts its parameters and matches the approved seed's content hash. It then runs the exact parsed scene it verified. A client cannot select an executable module, grant access with a manifest or request another seed path.

Author a revision in `worlds/`, review its registered ID and tenant, then export and verify offline.

```powershell
python scripts/manifest.py export --lot doltone
python scripts/manifest.py verify
```

Export writes a local `DRAFT_NOT_PUBLISHED` envelope. The wrapped validation candidate uses the v1 schema's required publication literal and a fixed epoch timestamp. Its example-domain asset URI is an offline identifier. During exploration, the authenticated endpoint `/api/worlds/<lot>/fallback.svg` serves the actual hashed seed-model floor plan. The service starts with an empty list of Falak bindings. Public launch, production deployment, human Gate 9 approval and live Falak mutation remain separate.

## Verification

```powershell
node --test tests/server.test.mjs
python tests/server-manifest-proof.py
python tests/server-restart-proof.py
python tests/server-anu-proof.py
```

The transport suite checks two distinct event streams, lot scoping, optimistic editing conflicts, idempotent retry, collision rejection, snapshots, undo/redo, byte-range delivery, private approval/reversal and consented peer signalling. The restart proof kills the CLI process and uses a second process, the original fixture cookie and the same on-disk database. The manifest suite rejects modified geometry, a rehashed incompatible scene, wrong tenant/lot/revision and unregistered script parameters. The ANU proof requires the backend's Python dependencies. Physical-device performance, voice listening quality, hosted identity configuration, distributed fan-out and independent production review require their own evidence.

## Showing an approved event photo

With the standalone GigOS pilot built, run the event desk alongside the realm.

```powershell
node scripts/event-desk.mjs --pilot C:/Dev/gig-os-doltone/venues/doltone-hyde-park
```

From the **private Doltone design**, open Settings → Open GigOS event desk. Choose or save a synthetic private event. Its GigOS studio link opens the existing QR collection and moderation workflow. After approving a photo there, refresh the event desk's approved photos, choose a table or display and select **Place private photo**. Keep the desk open while presenting. **Clear photo** releases the image immediately.

The desk rechecks consent, moderation status and GigOS access before transferring a downsized bitmap to the originating private designer window. It renews permission while the preview is active. A deletion, rejection, loss of access, lot change or closed desk removes the frame. A failed renewal expires within six seconds in an active window. The realm's configuration, approval, snapshots, public walkthrough and multiplayer stream carry no private media identifiers or pixels. The original pilot's sharing policy keeps photos private even when the spatial layout is approved.

An optional headless Chromium proof exercises guest consent, pending and approved status, display in the private scene, deletion and data separation. Set `PLAYWRIGHT_MODULE` to the installed Playwright module if needed and `REALM_EVIDENCE` to capture the synthetic test image and results. The test creates temporary stores, uses port 4399 for its event desk and releases it on exit.

```powershell
node tests/server-photo-proof.mjs C:/Dev/gig-os-doltone/venues/doltone-hyde-park
```

After building the browser bundle, run the two-party voice and table-arrangement proofs against temporary SQLite stores. Both use the Playwright module and evidence directory described above. Voice uses generated audio, local peer candidates and two explicit opt-ins. The arranger checks grouped pointer movement, named layout restore, chandelier state and mobile controls.

```powershell
node tests/server-voice-proof.mjs
node tests/server-arranger-proof.mjs
node tests/server-lifecycle-proof.mjs
```

The lifecycle proof samples Chromium rendering and resource counts while moving between the private and public lots on two profiles. Set `REALM_AISLE_MODULE` and `REALM_BASELINE_AISLE` together to replay the independently frozen 3 m walking route against the same GPU, Chromium version and effective pixel ratio. [GigOS and Pantry migration](pilot-migration.md)

## Generic spotlight haze

In **Build**, select a placed light, open **Adjust this fixture** and choose **Spot**. Set **Haze density** between 0 and 1 and apply the fixture. Older configurations open at zero. A positive density on an active spot adds one static scattering volume, tinted by its colour temperature. The shader integrates 16 samples along the camera ray through the bounded cone. Reach, beam spread, diffusion, intensity and falloff affect the result. Switching to another light source clears the density.

Opaque geometry in front of the volume's entry surface masks the beam through ordinary depth testing. An object inside the volume can still show haze contributed by the interval behind it. The scattering shader does not sample scene depth or a shadow map. The effect has no animated noise or room-wide fog. Run `node tests/server-haze-proof.mjs` after building for a real Chromium shader, authoring, persistence and foreground-depth check. [Fixture renderer](../client/lights.js) · [Browser proof](../tests/server-haze-proof.mjs)
