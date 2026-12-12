# Presence shared realm

The local walkthrough opens inside the provisional Hyde Park ballroom. A second browser profile can join as another person. A designer can enter the private lot, rearrange a setting, change an individual fixture or build a room, then save a revision. An explicit approval updates the public local walkthrough. The event desk keeps guest lists, bookings and media in GigOS. The venue dimensions are illustrative.

## Build and enter

Use the full Flora_fauna checkout, Node 24, npm and Python 3.12 with the backend's pinned Marshmallow 3.21.3. The manifest resolver imports the existing ANU v1 validator. Run these commands from this directory.

```powershell
npm ci
python scripts/manifest.py verify
npm run build
npm test
npm start
```

Open [the public walkthrough](http://127.0.0.1:4398/). For private design, use the invitation printed by that server process. **Arrange** moves event settings as a group. **Build** provides room construction, measurements, alignment, materials, lighting, hierarchy and scene interchange. **Settings** switches rendering profile, perspective and opt-in voice. Select an object for its action. Drag to look and walk using W A S D, the arrow keys or the touch controls.

To try a wedding layout, choose a named table in **Arrange**, drag one of its chairs and change **Place settings** between draped linen, napkin rings and cleared covers. Undo restores the entire setting. A separate visitor browser profile sees the current public layout until a designer approves the private revision. The independent review includes a recording of this journey. [Review, timings and outstanding gates](../../../docs/presence-realm/DELIVERY.md)

To connect the event desk, run the following from a second terminal. Supply the location of a built copy of the existing Doltone pilot.

```powershell
node scripts/event-desk.mjs --pilot C:/Dev/gig-os-doltone/venues/doltone-hyde-park --port 4399
```

Open **Arrange → Open private seating desk** in the private world. The event desk maintains its own SQLite database, event revisions, consent and deletion controls. [Server operation and ANU identity](docs/server.md) · [GigOS and Pantry migration](docs/pilot-migration.md)

## Runtime boundaries

| Component | Responsibility |
|---|---|
| ANU | Existing bearer identity and owner-node decisions. Each scoped mutation rechecks the mapped owner in ANU mode. |
| Presence | A verified world seed, canonical units, rendering, collision, allowed object behaviours, durable layouts, avatars, spatial voice and revisioned edits. |
| GigOS | The venue's model and original event service, event design, guest assignments, moderation and approved event media. |
| Hermes | Commercial processing stays in its source services. The local realm has no payment, invoice or booking authority. |

An installed seed resolves through the v1 manifest, the package registry and a pinned digest. SQLite retains the current revision, history, idempotency receipts and saved configurations. SSE transports authorised lot changes and transient peers. Client approval is checked against both the private and public revision. The `worlds`, `contracts`, `shared` and `integrations` directories are the authored interchange boundary. A renderer profile changes how the same state is drawn.

## Rendering and offline preparation

Interactive profiles use a local HDR environment, material maps, instanced furniture and adaptive detail. Standard and High load a small baked spherical-harmonic volume captured from the room. Each of three lighting presets contains twenty measured probe positions. High adds ambient occlusion. Architectural Preview progressively traces a stationary scene within its geometry and GPU budget. Larger scenes use an explicitly labelled supersampled raster fallback. Movement returns to interactive rendering. An optional local Gaussian relief exercises hybrid capture on an editable collision proxy. [Hybrid capture handoff](integrations/capture/README.md)

Arrival draws the actual navigable geometry using simple shading while the full lighting and reflection shaders compile. Standard glass samples the opaque screen image and High uses physical transmission. The evaluation records first geometry, first movement and the first fully shaded frame separately. [Recorded startup](../../../docs/presence-realm/evaluation/candidate-07/arrival-integrated/results.json)

The optional offline bake command uses Chromium with WebGL2. It operates on a disposable server and writes the local lighting component of the asset library. Rebuild after a bake. Playwright-based scripts accept the installed Playwright module path in `PLAYWRIGHT_MODULE` and Chromium's location in `PLAYWRIGHT_BROWSERS_PATH`.

```powershell
node scripts/bake-lighting.mjs
npm run build
node tests/preview-proof.mjs
node tests/browser-proof.mjs
```

## Deployment and rollback

Build the browser files on the target host using the lockfile. Install the full matching checkout so the CLI can resolve its owning validator. Run the Node service with a durable, writable SQLite directory outside `dist`. The supported installation binds to loopback. For a separate staging copy, give the realm `--port 4400 --event-port 4401 --db .local/staging.sqlite` and the event desk `--port 4401 --realm-port 4400 --store .local/staging-events`. Hosted multi-host operation, trusted ingress, production identity mappings, physical-device acceptance and human launch approval remain open. [Operator instructions](docs/server.md)

For rollback, stop both processes and select the previous source revision together with its matching databases. Preserve the SQLite files and any adjacent WAL/SHM files as a set. Existing ANU deployments and the standalone GigOS pilot have independent release paths.
