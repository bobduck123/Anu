# Independent Doltone assessment, candidate 06

**Stage 3 decision: RETURN. Independent weighted score: 7.70/10.** The source-frozen pilot scored 5.775 and C05 scored 7.60. C06 makes the ballroom navigable in about one second and improves the appearance of actual flowers and wine glass. Its default guest-table close-up shows napkins passing through the cloth and plates. Fully shaded Standard movement also misses the 60 Hz target on the integrated GPU. Stage 3 should remain open before expansion to the second world.

The reviewer was a separate evaluation agent who authored no product implementation or assets. The review used the pilot's pre-implementation rubric, camera positions, browser, hardware and independent local servers. Half-point judgements express the highest anchor supported across the tested cases. Familiarity with the pilot and recognisable interface makes this an independent agent evaluation; human venue-owner approval remains pending. [Rubric](../RUBRIC.md) · [Pilot assessment](../BASELINE.md) · [Previous candidate](../candidate-05/REVIEW.md).

[Five-view matched sheet](matched-views.jpg) · [Seven native A/B pairs](comparison/) · [Native guest-table close-up](screens/05-table-setting-closeup.jpg) · [Native bridal-table detail](screens/04-bridal-table-florals.jpg) · [8-second walkthrough](walkthrough-discrete/walk-look-views-lighting.webm) · [Three cover styles in Arrange](arrange-covers.jpg).

| Dimension | Weight | Pilot | C05 | C06 | Required | Evidence for this rating |
|---|---:|---:|---:|---:|---:|---|
| Lighting | 15% | 6 | 7.5 | 7.5 | 9 | The window key crosses the bridal cloth, and the stage retains some detail at dusk. The flat illumination on near plates and chair cushions and the weak contact beneath covers remain apparent. |
| Materials | 15% | 5 | 7 | 7.5 | 10 | Refraction brings chair backs and candlesticks into the wine bowls. The large glasses show pronounced soft distortion, while the nearest champagne glasses read as evenly tinted. The photographed linen has grain and the mantel reflects individual pendants. Close pendant crystals still present repeated grey facets. |
| Geometry | 15% | 5.5 | 7.5 | 7 | 9 | The distinct low, branching and taller flowers improve both the urns and the guest compote. In the canonical evening view porcelain crosses the napkin tops and green tail fragments appear separately below the table edge. This repeats around the foreground table at normal guest distance. |
| Architectural composition | 10% | 7.5 | 8 | 8 | 9.375 | The aisle, arched windows and terminating mantel work in the wide views and when walked. Outside the windows, repeated similar tree crowns limit the sense of the real park. Venue measurements remain provisional. |
| Atmosphere | 10% | 6 | 7.5 | 8 | 9 | The asymmetric sprays, amber sconces, cool evening windows and identifiable guest settings give the event character in both lighting conditions. There is little variation across successive tables. |
| Interaction and embodiment | 10% | 5.5 | 8 | 8 | 8.875 | Walking responds before full shading. Pointer look, preset visits, contextual fixture control and two-browser presence work. Cross-world social travel and physical listening quality require wider evidence. |
| Spatial creation | 10% | 6.5 | 8.5 | 8.5 | 9.125 | A natural click on Arrange frames a named table. A chair drag moves the full setting, Undo restores it, and a named layout can be saved. Three cover styles visibly update their table. Advanced versions and individual fixtures require additional menus. |
| Performance | 10% | 4 | 7 | 7.5 | 8 | Meaningful arrival and full Standard PBR are substantially earlier. RTX and mobile-sized Performance exploration are near display cadence on this host. Standard Intel p95 varies from 21.4 to 39.1 ms; the encoded shared edit also contains a 50.3 ms interval. |
| Interface and experience | 5% | 7 | 8 | 8 | 9.25 | The room dominates public arrival. Designers can name, style and move grouped settings through event-language controls. The phone-size view is usable with four directional buttons; independent physical-mobile accessibility and comfort remain unverified. |

None of the nine cumulative thresholds is satisfied. Material and geometry gains in individual objects do not cancel the visible defect in the default table setting.

## Navigation, loading and frame pacing

The independent startup trial sent a real W key to the current canvas. Intel drew the first navigable geometry at 1.021 s. The browser delivered the key at 1.209 s, and the camera had moved at 1.282 s, **73 ms after keydown and over one second before full PBR**. Full PBR arrived at 2.349 s. This trial uses fresh browser/server processes and local files. Browser/driver caches and operating system state can affect subsequent samples. [Early input and both frame markers](arrival-integrated/results.json).

The matched 3 m aisle begins only after full quality and the required venue materials are available. All desktop tests used Chromium 147.0.7727.15, D3D11, 1440 × 900 and DPR 1. The host has an Intel Core Ultra 9 275HX, Intel Graphics 0x7D67 and an RTX 5070 Laptop GPU. Movement used W and the outermost renderer draw was fenced with a pixel read. The emulated phone used the actual forward touch control on a 390 × 844 CSS viewport, DPR 2 and Performance scale 0.8. The pilot required its Design section for its on-screen walking joystick.

| Run | Intervals | Median / p95 / p99 interval, ms | Median / p95 / p99 fenced draw, ms | First / full PBR, s |
|---|---:|---|---|---|
| [Pilot Intel](../observations/fixed-aisle.json) | 38 | 47.4 / 52.1 / 68.4 | 47.2 / 51.7 / 68.1 | — |
| [C06 Intel Standard](aisle-integrated/results.json) | 86 | 16.9 / 39.1 / 52.5 | 15.2 / 38.1 / 52.0 | 1.06 / 2.40 |
| [C06 Intel repeat](aisle-repeat-integrated/results.json) | 101 | 16.6 / 21.4 / 26.0 | 13.7 / 20.8 / 24.9 | 1.24 / 2.52 |
| [Pilot RTX](../observations-discrete/fixed-aisle.json) | 105 | 16.6 / 17.6 / 17.7 | 11.8 / 13.7 / 16.9 | — |
| [C06 RTX Standard](aisle-discrete/results.json) | 102 | 16.7 / 17.9 / 18.1 | 6.9 / 10.6 / 15.7 | 0.86 / 2.06 |
| [Pilot emulated phone, Intel](../observations/fixed-touch-aisle.json) | 101 | 19.3 / 21.9 / 23.4 | 19.1 / 21.5 / 23.1 | — |
| [C06 emulated phone, Intel](mobile-integrated/results.json) | 102 | 16.5 / 17.9 / 18.5 | 5.7 / 9.2 / 12.8 | 1.24 / 2.38 |

The pilot and C06 render different content with their delivered quality policies. Tested C06 Intel p95 improves upon the pilot by 1.33–2.43×, depending on the sample. The RTX's median draw cost improves from 11.8 to 6.9 ms while delivered p95 remains near the refresh interval. These bounded checks do not certify sustained performance, power draw or thermal behaviour on a physical phone.

## Shared actions, persistence and capability gates

- **Environmental interaction passed the sampled operations.** The real walkthrough includes a 1.40 m walk, pointer look, Ballroom arrival, a private-lot visit, dusk and Place setting. Individual fixture control changed the W1 chandelier to 6000 K and output 2.25 while the other 23 fixture records remained unchanged. [Walk trace](walkthrough-discrete/results.json) · [Video contact sheet](walkthrough-frames.jpg) · [Fixture trace](arrange-discrete/results.json).
- **Spatial editing passed the sampled operations.** Dragging a visible chair moved a table and all ten chairs 0.25 m, with a placement preview. Undo restored all eleven positions. A quarter-metre nudge and named save worked. Ringed, cleared and draped covers rendered distinctly at revisions 6, 7 and 8. The ringed and cleared choices avoid the default drape defect in the observed view. [Arrange recording](arrange-discrete/arrange-and-fixture.webm) · [Full-size draped view](arrange-discrete/covers-draped.jpg).
- **Persistence passed the sampled restart.** A second designer received the moved table at private revision 3. The public visitor stayed at revision 1 and day. Undo restored the original layout in private revision 4. A fresh server and browser reopened the same public and private values. During the recorded edit, 15 synchronized draws gave 7.0 ms median and 14.3 ms p95. The 14 frame intervals gave 16.6 ms median and 50.3 ms p95. The small sample includes video encoding. [Shared edit](drag-discrete/grouped-table-drag.webm) · [Raw trace](drag-discrete/results.json) · [Reopened state](reopen-discrete/results.json).
- **Visual fidelity and performance fail Stage 3 acceptance.** Runtime portability, end-to-end security and permissions, and independence from runtime AI remain pending for the complete system. Private/public separation is demonstrated on this specific local journey. Wider evidence or a further independent acceptance test is required for those gates.

## Capture and source identity

Five clean High-fidelity views use the unchanged poses, target and field of view. Desktop and phone arrivals retain the shipped camera and controls. Before each still, the reviewer verified full PBR, a drawn batch of decoded cut flowers, four instantiated jacaranda crowns and the decoded albedo, normal and roughness linen maps. The bridal view also contains the cut urns and garland. The flowers combine periwinkle, stinkkruid and gazania. [Per-shot proofs](screens/results.json) · [Per-shot SHA-256](matched-capture-sha256.json).

| Artifact | SHA-256 |
|---|---|
| [Frozen file list](fingerprint.json) | `721f626819f3a7574a2b2d117bd2404d5fe54fa835f4c3b2fc324d2dff270e7d` |
| Seven-image capture manifest | `de3efd68126eb8c1c3a88ba1bc4188baf61e4e8e88076e01c15c14131685cbe2` |
| Matched contact sheet | `0eab7413fb55cc3261c8239eda10da62992f4d50f95c56aface90ace72eafcfc` |
| Native guest-table image | `abc75b5359bd32a73c34de8502a8ddf67d2cc3c9c7f7f9c4032509ac7280b133` |
| Frozen cut-botanical GLB | `cc35bd90a62e1f1c6df80aedad4359545901b93dc506754ddbdb222c2659dbe1` |
| [Later source ledger](../../acquisition/assets/venue-provenance.json) | `11a2cde27bb8c1c27cd77f7a5757c637dd63ce9d04c9d57ce1385d8b747e686c` |

The later source ledger records the three species with CC0-1.0 source references and the same GLB hash as this freeze. The input’s original source ledger preceded those three metadata entries. The code, assets and images reviewed remain identifiable independently of that documentation change. The owner manifest verifier reproduced Doltone digest `dffe64b6593ffaaca7e5378a935658d6c667846f21cfac5c3a68625ed4c2a53f`.

The observed napkin intersections, optical response and Intel frame pacing can be corrected without venue access. Establishing physical fidelity to Doltone still needs referenceable dimensions and consistent photographs of the actual room and settings, which could be provided by the venue. All evidence was produced locally with synthetic credentials and disposable stores.
