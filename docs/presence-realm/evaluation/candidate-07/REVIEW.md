# Independent Doltone assessment, candidate 07

**7.90/10. Stage 3 decision: RETURN.** C07 fixes the guest-table intersections found in C06, improves integrated-GPU frame pacing and preserves the fast navigable arrival. The pilot scored 5.775 and C06 scored 7.70. The 9/10 overall target and the required visual scores remain unmet, so the Doltone gate remains open before expansion to the second world.

The independent reviewer produced evaluation scripts and evidence and made no product changes. Each rating uses the rubric frozen before implementation. No venue-owner or other human acceptance has been recorded. The partially recognisable interfaces preclude a double-blind claim. [Fixed rubric](../RUBRIC.md) · [Pilot assessment](../BASELINE.md) · [Previous evaluation](../candidate-06/REVIEW.md).

[Five matched views](matched-views.jpg) · [Seven native A/B pairs](comparison/) · [Full-size corrected guest setting](screens/05-table-setting-closeup.jpg) · [Bridal flowers](screens/04-bridal-table-florals.jpg) · [Crystal pendant](screens/06-chandelier-closeup.jpg) · [Current walkthrough](walkthrough-discrete/walk-look-views-lighting.webm).

| Dimension | Weight | Pilot | C06 | C07 | Required | Evidence |
|---|---:|---:|---:|---:|---:|---|
| Lighting | 15% | 6 | 7.5 | 7.5 | 9 | The stage remains legible at dusk and the windows cast light over the bridal setting. Plate, cloth and cushion contacts are weak under the broad guest-table fill. |
| Materials | 15% | 5 | 7.5 | 7.5 | 10 | Wine bowls distort objects behind them, metal catches distinct highlights and the mantel mirror resolves multiple pendants. Some glasses have heavily blurred refraction. Crystals present as repeated grey facets in the close view, with few convincing transmission highlights. |
| Geometry | 15% | 5.5 | 7 | 8 | 9 | The draped covers now run continuously across the plates and over the skirt. The detached fragments seen in C06 have gone. The fabric still follows a broad, similar bend at every seat. Branching cut flowers, fluted urns and distinct dinnerware hold their shape at guest distance. |
| Architectural composition | 10% | 7.5 | 8 | 8 | 9.375 | Window rhythm, aisle clearance and the focal mantel read clearly at both eye heights. Repeated tree crowns limit exterior depth and venue dimensions remain provisional. |
| Atmosphere | 10% | 6 | 8 | 8 | 9 | Cool evening windows, warm sconces and asymmetrical flower sprays convey an event. Repeated foreground settings and relatively empty side walls remain conspicuous while walking. |
| Interaction and embodiment | 10% | 5.5 | 8 | 8 | 8.875 | Walking responds while full shading compiles. The walkthrough shows movement, view selection and entering the private design. A designer adjusted one chandelier without changing its neighbours. Physical listening and cross-world social use remain open. |
| Spatial creation | 10% | 6.5 | 8.5 | 8.5 | 9.125 | A normal chair drag moves the ten-chair group and table together. Undo, precise movement, naming and all three styles work in Arrange. Restoring a saved layout or adjusting individual fixtures still requires other menus. |
| Performance | 10% | 4 | 7.5 | 8 | 8 | Both full Standard Intel runs returned near-60 Hz frame pacing, with p95 at 17.9 and 17.5 ms. The RTX and Intel touch-emulation runs remained similarly paced. Sustained sessions on a physical phone remain unverified. |
| Interface and experience | 5% | 7 | 8 | 8 | 9.25 | Direct arrival preserves most of the screen for exploration. Arrange uses event-language controls with immediate visual feedback. Phone movement uses four screen buttons, and physical-device accessibility remains open. |

Performance reaches its dimension threshold. The other eight dimensions remain below their cumulative relative or absolute thresholds.

## Measured movement and arrival

The two desktop adapters are an Intel Graphics 0x7D67 and an NVIDIA GeForce RTX 5070 Laptop GPU on the same Core Ultra 9 275HX laptop. Chromium 147.0.7727.15 used ANGLE/D3D11. Desktop Standard ran at 1440 × 900, DPR 1. Each run completed the same unobstructed 3 m aisle by holding W, with a synchronized one-pixel read after each outermost renderer draw. Both C07 Intel runs have 102 intervals. The phone-sized test used a held forward touch at 390 × 844, DPR 2 and Performance scale 0.8. The pilot uses its own delivered quality policy.

| Route | Median / p95 / p99 frame interval, ms | Median / p95 / p99 fenced draw, ms | First navigable / full PBR, s |
|---|---|---|---|
| [Pilot Intel](../observations/fixed-aisle.json) | 47.4 / 52.1 / 68.4 | 47.2 / 51.7 / 68.1 | — |
| [C07 Intel](aisle-integrated/results.json) | 16.5 / 17.9 / 18.1 | 11.6 / 13.5 / 13.9 | 1.01 / 2.12 |
| [C07 Intel repeat](aisle-repeat-integrated/results.json) | 16.7 / 17.5 / 18.0 | 11.7 / 13.5 / 14.0 | 1.11 / 2.41 |
| [Pilot RTX](../observations-discrete/fixed-aisle.json) | 16.6 / 17.6 / 17.7 | 11.8 / 13.7 / 16.9 | — |
| [C07 RTX](aisle-discrete/results.json) | 16.6 / 17.9 / 18.1 | 5.7 / 9.5 / 10.5 | 0.78 / 1.82 |
| [Pilot emulated phone on Intel](../observations/fixed-touch-aisle.json) | 19.3 / 21.9 / 23.4 | 19.1 / 21.5 / 23.1 | — |
| [C07 emulated phone on Intel](mobile-integrated/results.json) | 16.6 / 17.5 / 17.9 | 5.6 / 7.5 / 9.7 | 0.97 / 1.91 |

Intel p95 improved **2.91–2.98×** compared with the pilot and both C07 runs improved on the previous candidate’s 39.1 and 21.4 ms. RTX delivered near-identical p95 cadence to the pilot at just under half its median fenced draw cost. The results apply to this route, scene and hardware.

In the separate startup trial the Intel displayed real venue geometry at 1.135 s. A trusted W key arrived at 1.301 s and produced observed camera displacement at 1.360 s, **59 ms after keydown**. Full PBR arrived at 2.355 s. First geometry and full shading are separate milestones. [Early-input trace](arrival-integrated/results.json).

## Editing and remaining acceptance gates

C07’s actual walkthrough covers a 1.40 m walk, pointer look, Ballroom arrival, entry to the private design, dusk and the guest Place setting. Arrange opened and framed Guest table 1. Dragging a chair moved the table and all ten chairs 0.25 m. Undo restored every position. A labelled nudge, named save and retrieval from the saved list succeeded. Ringed, cleared and draped covers committed at revisions 6–8. The reviewer changed W1 to 6000 K and output 2.25 through its contextual fixture controls; the other 23 fixture records remained unchanged. [Walk trace](walkthrough-discrete/results.json) · [Decoded walkthrough frames](walkthrough-frames.jpg) · [Arrange and fixture video](arrange-discrete/arrange-and-fixture.webm) · [Arranging trace](arrange-discrete/results.json).

Visual fidelity fails the Stage 3 gate. The independently checked local environmental interactions and edits pass their bounded tests. The performance score reaches its minimum, while the wider performance gate still lacks physical-phone and sustained-load proof. Runtime portability, complete security and permissions, and independence from runtime AI require separate system-wide evidence. Furnishing edits, lighting, navigation and materials can continue improving locally. Measured drawings and matched photographs from the real venue would support claims about the actual architectural scale, lighting and finishes.

Persistence also passed a fresh C07 three-browser and restart test. A second designer received dusk and the move from X = −4.00 m to −3.75 m at revision 3. An independent public visitor stayed at revision 1 and day, with its original layout. Undo restored the table at private revision 4. All browsers and the server closed, and a new server and browser reproduced both private and public states from disk. A parallel QA window was available during this functional replay, so its raw edit timing is excluded from the hardware comparison above. [Shared-edit recording](drag-discrete/grouped-table-drag.webm) · [Three-client trace](drag-discrete/results.json) · [Disk restart verification](reopen-discrete/results.json).

## Reproducibility

The seven stills include five matched High-fidelity poses, one Standard public arrival and one emulated phone Performance arrival. Each image was captured after full PBR, decoded cut flowers, four instantiated jacaranda crowns and the three decoded linen maps. C07’s source freeze includes the provenance records for periwinkle, stinkkruid and gazania. The isolated synthetic server, verifier and evidence remain local. [Per-view proofs](screens/results.json) · [Seven image hashes](matched-capture-sha256.json) · [Frozen source manifest](fingerprint.json).

| Artifact | SHA-256 |
|---|---|
| Frozen source manifest | `05698139358b55beb8bfd4dad1a8386b3c054a0d8f6538ee1ce385f095cd3ac7` |
| Seven-image capture manifest | `582c66384fe699b12a76019b9080ab232d66907d88467009cb672e0a4671510c` |
| Matched five-view sheet | `7fd807ea81c569ce303dd5873ff689f4bbdad0ea3ac4fd3c66221c1f01ddd514` |
| Native C07 guest-table still | `a4df75901701ba17db20f25ea45dff4553bd544a948deab0c938287a1bd49e77` |
| Source ledger included in this freeze | `11a2cde27bb8c1c27cd77f7a5757c637dd63ce9d04c9d57ce1385d8b747e686c` |

The owner manifest verifier reproduced Doltone digest `dffe64b6593ffaaca7e5378a935658d6c667846f21cfac5c3a68625ed4c2a53f`. The product input delta from the C06 freeze covers the furnishing and linen sources, client bundles and source ledger.
