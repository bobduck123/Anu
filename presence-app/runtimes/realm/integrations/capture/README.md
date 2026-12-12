# Gaussian capture layer

The public Doltone demonstration has one opt-in technical fixture. Add `&overlay=synthetic-relief` to the Doltone URL to display a brass-and-verdigris ornament on the reception sideboard. It is generated from an equation and contains no surveyed or photographed venue data. Its 3,542 Gaussian centres span 1.26 by 0.74 metres. Stand on the aisle side of the left-hand reception cabinet near the entrance and face its wood panel.

The normal room, networking and editable furniture use the shared scene. The existing cabinet supplies its physical dimensions, selection, inventory and collision. Moving or rotating the cabinet updates the independent Gaussian layer. A missing, invalid or deleted anchor hides the capture. Measured dimensions for a real installation would require a registered mesh proxy from its survey.

## Offline handoff

1. Open a locally licensed Gaussian PLY in the pinned SuperSplat checkout. Its local development command is `npm run develop` after installing the checkout dependencies. For a round-trip exercise, copy `assets/synthetic-relief.ply.bin` to a scratch file with a `.ply` suffix. [SuperSplat source and local setup](https://github.com/playcanvas/supersplat/tree/ad944eb8aca6eb0eff8c8e9f0e1848b269761b13)
2. Remove unwanted Gaussians, align the local axis and scale against the measured proxy, and choose **File → Export → PLY (.ply)**. Retain the raw local project and exported bytes as separate evidence. [Export menu](https://github.com/playcanvas/supersplat/blob/ad944eb8aca6eb0eff8c8e9f0e1848b269761b13/src/ui/menu.ts) · [Serializer](https://github.com/playcanvas/supersplat/blob/ad944eb8aca6eb0eff8c8e9f0e1848b269761b13/src/splat-serialize.ts)
3. For an approved asset, record the creator, asset-specific rights, original and derived digests, units, registration and bounds. Check the Gaussian count and transfer size. Add a reviewed entry to the build-time catalogue and package its bytes beneath local assets. The `.bin` wrapper allows the static server to use its existing binary MIME type; Spark receives the explicit `ply` format. The runtime accepts only the build-time catalogue key, loads from the same origin, verifies SHA-256 and checks the decoded count.
4. Compare the edited PLY in the scene against the independent collision geometry and against its disabled state. Record the browser, adapter, request origins, bounding dimensions and pixel change. This repository exercised the original fixture through Spark's actual PLY decoder and WebGL2 rendering. The SuperSplat GUI editing procedure is documented from its pinned source; that GUI round trip is unverified.

## Verification

Run `node --test tests/capture.test.mjs` from the realm directory. Rebuild the original synthetic fixture with `node integrations/capture/generate-fixture.mjs`. The checked-in binary is deterministic.

After `npm run build`, run `node scripts/check-capture.mjs <evidence-directory>` with a local Chromium installation and Playwright available. Set `PLAYWRIGHT_MODULE` if Playwright belongs to a separate workspace. Set `PLAYWRIGHT_BROWSERS_PATH` if Chromium uses a non-default directory. The script starts a local server using an evidence-directory database, opens the actual public application, captures the sideboard before loading, after rendering and after disposal, and asserts a visible pixel change.

Spark 2.4.0 is a lazy import. The library, renderer and fixture are fetched only after an explicit request. The product lockfile pins the published package and its integrity. [Spark source](https://github.com/sparkjsdev/spark/tree/ffe210dc0a45d0515a06c9235878108112827d61) · [MIT licence](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/LICENSE)

The component register records the upstream npm release, resolved fflate package and the complete locked Rust dependency graph rooted at spark-rs. The notices include the supplied licence texts. [Component register](spark-components.json) · [Third-party notices](THIRD-PARTY-NOTICES.txt)

The built local server serves the complete notices at `/THIRD-PARTY-NOTICES.txt`.
