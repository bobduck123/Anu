# Frozen Doltone baseline

Independent agent evaluation of the pre-upgrade Hyde Park Ballroom, 12 December 2026. The review used seven new rendered views, the normal browser controls, a separate walkthrough recording, instrumented exploration and the pilot’s existing evidence. The agent did no product implementation. This is an internal reference measurement.

**Weighted baseline 5.775 / 10.** The figures of three or more decimal places below result from the user’s arithmetic rules. The underlying judgement uses half-point increments. A candidate scoring 9 overall can still fail a dimension or a defining capability gate.

| Dimension | Baseline | Effective minimum | Observed evidence |
|---|---:|---:|---|
| Lighting | 6 | 9 | Chandelier sources and wall lighting change the room. The daytime tabletop and floor share a broad, almost uniform illumination. The fireplace corner absorbs detail, and the evening wall pools repeat regularly. |
| Materials | 5 | 10 | Porcelain rims, gold, glass and carpet are distinguishable. The napkins resemble rigid sheets, the linen skirt resembles a solid cylinder and the dark chair close-up has little visible material variation. |
| Geometry | 5.5 | 9 | Chairs have recognisable rails, cushions and stretchers, and the lighting fixtures have identifiable shapes. Identical place settings and angular roses stand out at guest distance. The fireplace surround and corner joints are unusually plain. |
| Architectural composition | 7.5 | 9.375 | The entry gives a clear axial view of the tables and fireplace. Window rhythm, side bays, ceiling and aisle work together. The exterior through the windows lacks depth. All dimensions remain provisional. |
| Environmental atmosphere | 6 | 9 | Day and evening suit a wedding reception, and the wall and window treatments change between the two looks. Identical tabletop dressing and the empty exterior limit the sense of an inhabited location. |
| Interaction and embodiment | 5.5 | 8.875 | The browser supports first-person walking and a live lighting change. The movement keys require focus on the canvas. The sampled walk and editing flows provide no evidence of a second embodied visitor or object-level navigation collisions. |
| Spatial creation and editing | 6.5 | 9.125 | The operator can select an actual table, drag it on the grid and undo it. Styling and seating have dedicated controls. This flow has no free architectural construction or live collaborative editing. |
| Performance and responsiveness | 4 | 8 | First interactive frames take seconds, and the Intel adapter’s adaptive performance mode still exhibits slow movement and table-drag frame pacing. The earlier discrete-GPU report provides evidence of faster static rendering. Physical mobile remains unmeasured. |
| Interface and coherence | 7 | 9.25 | Direct eye-level entry, day strip and task-specific modes make sense. Two instructional/status blocks obscure the upper central scene on arrival. The equivalent phone screen devotes substantial space to them. |

The relative improvement target for geometry is 8.875, raised to 9 by its absolute floor. The materials score of exactly 5 activates the literal doubling rule and therefore requires 10. For interaction, environmental edits and interface quality, a blind reviewer needs actual operations alongside captures.

## Build and evidence

The baseline is the latest observed working copy on `feat/doltone-hyde-park-pilot` at `a6bb9ac82f24dfe821da9e54b96e5afdd3d2692f`, **including uncommitted pass-3 files**. The SHA-256 of `source-fingerprint.json` is `d015ec6a15f9a505028a26adda22b1d6bfb41577427910fd13a95bc7be0774dc`. The manifest fingerprints every copied application, engine, server, test and tool file plus build inputs. The isolated source is under `baseline-build`. Installed dependencies were copied from the pilot for this run. The copied lockfile supports a clean installation with `npm ci`. The original pilot, databases and other servers were untouched.

- The isolated build passed with Node 24.12.0 and Three.js 0.187.0. All 38 Node tests and eight Presence manifest checks passed. The v1 validator was read from Flora_fauna revision `1a65f0df2a6f73038386054a11ba179dbb4fd6ec`.
- All [29 browser regression journeys](baseline-build/venues/doltone-hyde-park/evidence/e2e-results.json) passed on the same isolated build. They include photo consent and moderation, private seat lookup, event booking and handover, immutable save/reload, a read-only share, keyboard editing, emulated mobile and the no-WebGL fallback. The 13.8-second 1440 × 900 VP8 walkthrough was decoded and its key frames inspected.
- Seven fresh captures, including exact camera positions, query presets and timings, are in [the matched views](baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/benchmark.json). Desktop was 1600 × 1000 at DPR 1. The emulated phone was 390 × 844 at DPR 2 on the desktop GPU. Full-stage detail captures disable automatic performance mode in the baseline by design. Normal arrival captures use default auto selection.
- [Arrival](baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/01-arrival-full-interface.jpg), [daylight axis](baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/02-long-axis.jpg), [bridal florals](baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/04-bridal-table-florals.jpg), [table close-up](baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/05-table-setting-closeup.jpg), [chandelier](baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/06-chandelier-closeup.jpg), [evening axis](baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/08-evening-dinner.jpg), [mobile arrival](baseline-build/venues/doltone-hyde-park/evidence/benchmark/frozen/12-mobile-arrival.jpg).
- The [new walkthrough](observations/baseline-walk-light-drag-undo.webm) exercises walking, evening lighting, the plan view and table dragging/undo. Two separate contexts isolate the [frame-time measurement](observations/exercise.json) from video-encoding overhead.

## Movement and editing measurements

Windows desktop, Intel Core Ultra 9 275HX, Intel Graphics 0x7D67, ANGLE D3D11, Playwright Chromium 147.0.7727.15 in headless mode. The exercise used 1440 × 900, CSS DPR 1, runtime high quality with automatically enabled performance mode and effective render DPR 0.8. First frame on navigation was 3.267 s. The camera advanced 4.845 m from arrival. A real pointer drag moved table `wed-t1` from x = −4 to −1.75 m at z = −2.6 m. Ctrl+Z restored x = −4 m. The design began with 265 placeable **instances**, including grouped chairs and objects. This count does not represent 265 different editing capabilities.

| Operation | Samples | Median | p95 | p99 |
|---|---:|---:|---:|---:|
| Walk, synchronised composer frame cost | 42 | 81.4 ms | 122.0 ms | 201.0 ms |
| Walk, elapsed time between rendered frames | 41 | 81.8 ms | 122.3 ms | 201.9 ms |
| Plan drag, synchronised composer frame cost | 36 | 44.4 ms | 72.2 ms | 78.0 ms |
| Plan drag, elapsed time between rendered frames | 35 | 65.9 ms | 80.4 ms | 81.0 ms |

The instrument reads one pixel after the actual composer render. This synchronises GPU completion and can add pipeline overhead. The interval includes stalls outside the composer and the input cadence during dragging. Use the same method and operation to calculate a ratio. These short runs characterise the sample. For longer-run conclusions use more frames and repeated navigation with cold browser and GPU caches. The reported p99 is near the maximum at these sample sizes. The pre-existing pilot discrete-GPU report measured static rendering at 11.5 ms median on an RTX 5070 Laptop GPU. Static cost does not establish smooth movement. No physical phone or second user's baseline interaction was measured.

A separate [fresh discrete-adapter repeat](observations-discrete/exercise.json) used the same host, viewport, browser, camera start and exercise, with the RTX 5070 Laptop GPU confirmed in WebGL. Full quality at DPR 1 produced 16.4 / 19.0 / 23.5 ms median / p95 / p99 walk intervals and 14.3 / 18.6 / 22.8 ms synced walk-render costs. Drag intervals were 33.6 / 50.9 / 65.7 ms and synced drag-render costs were 9.4 / 14.6 / 15.1 ms. Navigation to first frame took 2.949 s. The key was held for 40 measured frames on both adapters. The resulting path covered 1.162 m on the faster device and 4.845 m on the slower one, so the two samples should not be treated as an equal-distance head-to-head. Run `node baseline-run.mjs discrete` to repeat.

## Reproduction

From `baseline-build`, run `npm ci` when an installation is needed, `npm run hyde-park:build`, `npm run hyde-park:test` and `npm run hyde-park:contract`. From the evaluation directory, run `node baseline-run.mjs screens`, then `node baseline-run.mjs exercise`. The harness spawns a loopback-only HTTP server on a free port with a synthetic in-memory SQLite database. Set `PLAYWRIGHT_MODULE` and `PLAYWRIGHT_BROWSERS_PATH` to matching installations if the provided paths differ. The screen capture command writes the benchmark directory, and the exercise command writes the observation files. Copy the evidence first when a separate repeat is wanted.

## Candidate evaluation

Match units, pose, target, vertical FOV (58° landscape / 70° portrait), aspect ratio, atmosphere, camera travel and enabled effects. Compare direct-entry UI independently from clean image crops. Treat unmatched views or an unavailable premium close-up as incomplete. For visual-defect comparison, use the same five checks on both builds: convincing linen folds at the guest table, soft non-angular flower heads at the bridal table, legible daylight exterior depth, visible contacts beneath furniture, and crystal with plausible refractive or reflective variation. Retain all eight non-compensatory gates and the independent review requirement. No human sign-off has been recorded.

`python comparison.py BASELINE_DIR CANDIDATE_DIR NEW_REVIEW_DIR` makes native-resolution A/B boards for matching JPEG filenames, randomises which side contains each build for each view, and records unmatched views and source hashes. Form the qualitative preference before opening the generated key. A matched filename alone never proves a matched world-space camera.
