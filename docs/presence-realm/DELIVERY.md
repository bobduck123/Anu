# Shared Presence realm · internal review, 12 December 2026

The local ballroom supports a visitor, a second visitor and an authorised designer in the same persistent realm. A designer can move a table setting, adjust its chandelier, save the layout, approve it for the local walkthrough and return after a server restart. The standalone GigOS desk handles the event and its private guest photos. The latest independent visual score is **7.90/10** against **5.775/10** for the original pilot. The brief requires **9/10 overall** and every individual threshold. **Stage 3 remains open. The second creative world has not been built.**

[Enter the local ballroom](http://127.0.0.1:4398/?lot=doltone) · [Independent evaluation](evaluation/candidate-07/REVIEW.md) · [Matched views](evaluation/candidate-07/matched-views.jpg) · [Build, controls and rollback](../../presence-app/runtimes/realm/README.md)

## Implementation changelog and deliverables

| Brief item | Delivered in this branch | Evidence or limit |
|---|---|---|
| 1 · Shared runtime | A browser renderer and loopback server share lot state, editing, physics bounds, avatar motion, first/third-person cameras, presence and lifecycle. Three new commands in the owning Presence package expose build, start and test. | [Runtime](../../presence-app/runtimes/realm/) |
| 2 · Rendering | Performance, Standard, High and architectural preview use one scene. Interactive geometry appears before full shading. Local HDR and a baked irradiance volume complement adjustable direct lighting, mirrors, contact, glass and controlled spot haze. High adds GTAO and transmission. Preview progressively path traces a supported static scene. | [Optical tests](final-browser/optics.json) · [Path tracing](final-browser/architectural-preview.json) · [Haze](spotlight-haze/spotlight-haze.json). Four samples remain visibly noisy. |
| 3 · Contracts | An installed lot resolves through the existing ANU v1 validator, a versioned module descriptor, a registry and a verified seed digest. The payload carries materials, units, profiles, behaviour, assets and capabilities. | [Validator and CLI](../../presence-app/runtimes/realm/scripts/manifest.py) · [Strict manifest cases](server-manifest-tests.txt) |
| 4 · Library | Local timber, marble, fabric, photographed linen and HDR resources, authored venue furniture and fixtures, licensed cut flowers and local park assets. The optional Spark fixture combines 3,542 synthetic Gaussians with an editable collision proxy. | [Acquisition and licences](acquisition/REGISTER.md) · [Capture inspection](acquisition/capture-inspection/browser.json). Actual venue scan and SuperSplat editing round trip remain open. |
| 5 · Build Mode | Arrange offers named table settings, chair/table group drag, quarter-metre moves and three cover styles. Advanced Build provides modular architecture, dimensions, selection hierarchy, transforms, surface alignment, finishes, lighting, templates, history, import/export and local revision approval. | [Two-browser editing](final-browser/browser-proof.json) · [Grouped editing](arranger/arranger-proof.json) |
| 6 · Behaviours | An allowlisted interaction vocabulary handles doors, storage, seats, switches, media, art and lot transitions. Product adapters supply the associated operations. | [Interaction controller](../../presence-app/runtimes/realm/client/app.js) · [Authoritative operations](../../presence-app/runtimes/realm/server/operations.mjs). Live Pantry stock, purchases and a general-purpose animation authoring system remain open. |
| 7 · Persistence and multiplayer | SQLite transactions store revisions, retries, configuration saves and approval history. SSE delivers lot-scoped edits and avatars. Real ANU routes validate the mapped owner in ANU mode. Opted-in WebRTC peers connect through local ICE candidates. | [Restart at revision 21](server-process-restart.json) · [ANU owner and cross-owner proof](server-anu.log) · [Two peers with generated audio](voice-and-embedded-texture.json). Physical listening, cross-network voice and distributed load remain open. |
| 8 · Doltone | The migrated 263-entity venue uses Presence cameras, store and shared infrastructure with a GigOS geometry and event adapter. Multiple clients can walk it, arrange settings and change fixtures independently. | [Native close-up](evaluation/candidate-07/screens/05-table-setting-closeup.jpg) · [Independent assessment](evaluation/candidate-07/REVIEW.md). Premium venue presentation remains below the agreed standard. |
| 9 · Second world | Outstanding. The registry reserves a listening-room identifier. No reference world is claimed for that reservation or for the ballroom's paired design lot. | Stage 3 requires resolution of the ballroom's visual deficiencies before expansion. Cross-world portability remains unverified. |
| 10–11 · GigOS and migration | Versioned layout exchange preserves the source event's seating, cues and private guest data. Approved, opted-in event photos can appear on a private designer's 3D table surface and are removed following deletion. The migration document identifies the actual Pantry membership and visibility checks. | [Photo journey](final-browser/private-photo-result.json) · [Incremental migration and rollback](../../presence-app/runtimes/realm/docs/pilot-migration.md). Live Pantry and hosted Hermes processing remain with their owning pilots. |
| 12 · Acquisition | 26 repositories inspected and classified, 13 external CC0 sources in the distributed art library, four more models assessed for offline authoring. Version pins, per-asset licences, build recipes and third-party notices are included. | [Register](acquisition/REGISTER.md) · [Byte-for-byte artwork rebuild](acquisition/artwork-rebuild.json) |
| 13–16 · Verification | Automated local checks, seven matched views, normal-entry interactions, a recorded walkthrough, GPU-fenced measurements and an evaluator independent of product implementation. | [Original benchmark](evaluation/BASELINE.md) · [Fixed rubric](evaluation/RUBRIC.md) · [Final independent review](evaluation/candidate-07/REVIEW.md) |
| 17–18 · Handover | This changelog, verification limits, operator build and deployment instructions, migration and rollback. | [Runtime README](../../presence-app/runtimes/realm/README.md) · [Server guide](../../presence-app/runtimes/realm/docs/server.md) |

## What the evaluation established

The independent agent used the same camera positions, atmosphere, browser and laptop GPUs for the pilot and the upgrade. It checked the fully shaded scene and decoded artwork before capturing. It separately tested the first live response to movement. There has been no human venue or launch approval.

| Metric | Pilot | Latest ballroom |
|---|---:|---:|
| Independently weighted visual and experiential score | 5.775/10 | 7.90/10 |
| Intel Graphics 0x7D67, 3 m aisle, p95 frame interval | 52.1 ms | 17.9 ms and 17.5 ms on repeat |
| RTX 5070 Laptop, same route, p95 interval | 17.6 ms | 17.9 ms |
| Intel, touch input and emulated phone viewport, p95 interval | 21.9 ms | 17.5 ms |
| Intel, first scene draw / first full Standard draw | Different pilot loading path | 1.01 / 2.12 s and 1.11 / 2.41 s |

On a separate Intel run, a real walking key moved the camera 59 ms after keydown, before full shading. The two Intel Standard comparisons improved p95 frame interval by 2.91× and 2.98×. On an earlier equal-effective-DPR Performance comparison, median fenced render cost fell from 47.2 to 8.4 ms. These figures describe the measured routes and presets. The RTX p95 did not improve. A physical phone and sustained multiplayer workload still need measurement. [Input trace](evaluation/candidate-07/arrival-integrated/results.json) · [Final timings](evaluation/candidate-07/REVIEW.md) · [Performance and idle lifecycle](lifecycle/REPORT.md)

| Non-compensatory gate | Outcome |
|---|---|
| Visual fidelity | Failed. Lighting and materials scored 7.5 each and geometry scored 8. Continuous table linen, identifiable flowers and glass refraction improved. Repeated chandelier facets, weak contact lighting and limited close-range surface distinction remain visible. |
| Environmental interaction | Passed sampled shared fixture, visit and object interactions. Physical social experience has no human acceptance. |
| Spatial editing | Passed sampled placement, grouped drag, undo, named save and private editing controls. The independent dimension scored 8.5 against the brief's 9.125 requirement. |
| Persistence | Passed real restart and sampled two-designer revision, save, undo and public/private separation. |
| Runtime portability | Open. Public/private Doltone lots share contracts and the renderer. A second architecturally distinct world is required to establish portability. |
| Performance | The final independent dimension reached its rubric threshold of 8. The whole gate remains open for physical mobile, sustained use and memory/power behaviour. |
| Security and permissions | Owner/other-owner, local visitor/designer, private media, conflict and retry tests passed. Hosted tenancy, ingress and external security review remain open. |
| Independence from runtime AI | The tested local journeys use bundled assets and deterministic logic. The optional capture proof observed zero external requests. A separate system-wide acceptance review remains open. |

## Build, tests and inspection

Use the full ANU checkout at base `1a65f0df2a6f73038386054a11ba179dbb4fd6ec`. The reviewed source pilot was GigOS `a6bb9ac82f24dfe821da9e54b96e5afdd3d2692f` plus the captured local pass. Using that commit alone would omit the artwork and renderer under comparison. The evaluator froze its input files and the reviewed candidate separately. [Baseline fingerprint](evaluation/source-fingerprint.json) · [Final source fingerprint](evaluation/candidate-07/fingerprint.json)

From `presence-app/runtimes/realm`, use the following checks. The normal installer and isolated service startup are documented in the runtime README. Browser checks require matching Playwright and Chromium installations.

```powershell
npm ci
python scripts/manifest.py verify
npm run build
npm test
python tests/server-manifest-proof.py
python tests/server-restart-proof.py
node tests/browser-proof.mjs
node tests/optics-proof.mjs
node tests/preview-proof.mjs
$env:REALM_TEST_EVENT_PORT='4402'
node tests/server-photo-proof.mjs C:/Dev/gig-os-doltone/venues/doltone-hyde-park
```

All 16 realm tests and four additional strict manifest cases passed. The stored owner manifest passed its 15 existing focused tests. The frozen pilot passed 38 Node tests, 29 browser journeys and eight manifest checks. The broad ANU Flask suite recorded **360 passes and three failures**. The same Presence DNA preview, publish and archive failures reproduced on the untouched base. The final browser runs passed shared editing, private approved media and deletion, Standard/High optics and real architectural path tracing. At 760 × 480 the tracer accumulated 4.25 samples in 29.5 seconds with no reported browser errors. [Final interactive checks](final-browser/browser-proof.json) · [Trace result](final-browser/architectural-preview.json) · [Backend comparison](backend-regression.json)

A fresh Git export with the owning Presence package configuration installed the locked dependencies, verified the manifest, built the runtime and passed all 16 tests. All 51 active browser files reproduced the independent candidate byte for byte. The final build script also clears 128 obsolete generated chunks left by earlier review builds. [Clean-install comparison](clean-build.json)

The editor, walkthrough, materials and venue adapter live under `presence-app/runtimes/realm`. The only change to the existing Presence package is its three entry scripts. This document, separate evaluations and acquisition evidence live under `docs/presence-realm`. Local QA used synthetic attendees, test nodes, event images and temporary credentials. Authenticated pilot services and production environments were outside the write scope.

## Review decision and rollback

Use the private design entry to change a table and chandelier, save a layout, reload and then explicitly approve it for the local walkthrough. Open a separate browser profile as a visitor to inspect the approved state. Original guest assignments and QR moderation are available through **Arrange → Open private seating desk**. To undo an approved revision use **Restore previous walkthrough**. To roll back the service, stop it, retain its SQLite database and WAL files together, and select the previous checkout and its matching database. The standalone GigOS event service can continue independently.

The next art pass should address the light immediately under covers and glasses, the cut and suspension of the close-up pendant, and the differences among ceramic glaze, fabric and upholstery across day and dusk. Check the native views against consistent venue photography. The official ballroom page documents the arched windows, 5 m ceiling and the black, white and gold interior. Other dimensions, fixture placement, flower selection and the park outlook remain provisional. Measured drawings and cleared close-ups would allow venue-specific claims to be verified. Re-run the fixed rubric before starting the distinct listening room. [Doltone's ballroom reference](https://doltonehouse.com.au/space/hyde-park-ballroom/) · [Independent evaluation](evaluation/candidate-07/REVIEW.md)
