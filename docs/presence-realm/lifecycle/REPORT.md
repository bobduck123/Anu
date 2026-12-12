# Foreground rendering and lot lifecycle

Chromium 147.0.7727.15 used the Intel 0x7D67 D3D11 adapter at 1440 × 900. The fixture served a frozen copy of the locally built bundle and used a temporary SQLite database. The app entry SHA-256 was `54acf3f7e6a24f531e837df3d848477e1602cb1669ebb2c06501272e178bc045`. Each profile visited the public walkthrough, entered the private design through Places, moved a guest table through Arrange, undid the edit and returned to the walkthrough. The test repeated the round trip three times. [Executable proof](C:/Dev/presence-realm-upgrade/presence-app/runtimes/realm/tests/server-lifecycle-proof.mjs)

| Measurement | Performance | Standard |
|---|---:|---:|
| Foreground stationary samples | 10 | 10 |
| Total sampled idle time | 18.009 s | 18.008 s |
| Scene draws / renderer passes during idle | 0 / 0 | 0 / 0 |
| Warm public-view geometries / textures / programs | 157 / 28 / 49 | 175 / 31 / 73 |
| Warm edited-table-view geometries / textures / programs | 157 / 28 / 49 | 175 / 31 / 75 |
| WebGL contexts created / lost after three returns | 7 / 6 | 7 / 6 |
| Attached canvases / retired Place objects reachable after GC | 1 / 0 | 1 / 0 |
| JS heap at first and third return after GC | 10.43 → 10.84 MiB | 11.14 → 11.65 MiB |

The input and simulation loop continued to receive about 60 animation-frame callbacks per second. Geometry, texture and shader counts matched at the same views in each cycle. JS heap grew by 0.41 and 0.51 MiB between the first and third returns. Those values include browser test instrumentation and establish only this run's short-term behavior. Driver allocation size, battery use and long-session heap behavior require separate measurements. [Raw samples](lifecycle.json)

Before the mirror fix, the stationary edited-table view drew 108 scene frames in 1.801 seconds. A mirror at projected y = 1.364 lay beyond the drawable frustum. The venue still requested its final reflection every frame. The fix shares the renderer's frustum criterion and refreshes eligible mirrors when a scene revision changes. The same edit/undo view produced zero draws on each of three post-fix samples. [Original reproduction](../lifecycle-before/lifecycle.json) · [Post-fix Standard run](../lifecycle-after-standard/lifecycle.json)

## Frozen 3 m walking comparison

The Performance run replayed the evaluator's frozen forward-key route at its original position and camera target. Chromium version, GPU, viewport, DPR 0.8 and GPU readback fence matched. The standalone pilot used its adaptive high preset. Presence used its Performance profile. Both completed the 3 m walk. [Frozen baseline data](../evaluation/observations/fixed-aisle.json) · [Shared route and fence](../evaluation/aisle.mjs)

| Metric | Frozen pilot | Presence | Baseline / Presence |
|---|---:|---:|---:|
| Fenced rendering cost, median | 47.2 ms | 8.4 ms | 5.62× |
| Fenced rendering cost, p95 | 51.7 ms | 12.6 ms | 4.10× |
| Frame interval, p95 | 52.1 ms | 17.7 ms | 2.94× |

The pilot yielded 39 fenced scene frames and Presence yielded 103. The ratios describe this single hardware and route pairing. The rendered images, active effects and pipelines differ, and a readback fence changes absolute timings. [Current raw samples](lifecycle.json)
