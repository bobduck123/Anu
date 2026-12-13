# Crankhaus place

A native Presence place: the Crankhaus bicycle workshop in the former Rising Sun service station, Newtown. It runs in the existing `presence-app`, on the shared `Place` renderer.

**Status: owner review.** Closed in production unless the server sets `PRESENCE_CRANKHAUS_PREVIEW=1`. Never indexed. Gate: 6, internal rehearsal.

## Run it

From `presence-app`:

```powershell
npm ci
```
```powershell
npm ci --prefix runtimes/realm
```
```powershell
npm run dev -- --port 3017
```

Open `http://localhost:3017/p/crankhaus`. The second install is needed because the app imports the realm runtime, which has its own `three`.

| Address | Opens |
| --- | --- |
| `/p/crankhaus` | Forecourt, at eye level |
| `?view=workshop` | Walks in |
| `?view=inspect` | Bicycle inspection |
| `?view=build` | Build tool |
| `?view=service` | Servicing enquiry |
| `?view=bicycles` | Listings |
| `&quality=performance`, `standard` or `high` | Forces a picture quality |

## How it fits into Presence

| Part | Where |
| --- | --- |
| Route and preview gate | `app/(public)/p/crankhaus/page.tsx` |
| Interface | `components/crankhaus/` |
| Owner records to page content, demo content, enquiry format | `lib/presence/crankhaus/` |
| Room, light, inspection camera | `room.js`, `surfaces.js`, `daylight.js`, `inspection.js`, `world.js` here |
| Bicycle library | `bicycle/`: `spec.js` is data, `parts.js` and `shapes.js` build geometry, `assembly.js` joins them |
| Editable building source | `source/`: parametric Blender scripts. `docs/measurements.json` holds dimensions and confidence |
| Runtime assets | `public/presence/crankhaus/` |

It uses the shared camera, movement, collision, selection and frame loop. The static route takes precedence over `/p/[slug]` for this one slug only.

## What the owner can already update

Nothing new was built for administration. Publish a Presence with the slug `crankhaus`, then use the existing studio. Published records replace all demo content.

| Owner edits in the studio | Visitors see |
| --- | --- |
| Collection "Bicycles" and its works: title, photos, availability, price label | Bicycles |
| Dimensions field, written as `Frame: Steel; Size: 54 cm` | Detail rows |
| Collection "Restorations" or "Custom builds". First photo before, second photo after | Restorations, with a before and after slider |
| Collection "Rides and events" or "News". Year field holds the date text | Community |
| Collection "Artwork" | Poster wall |
| Services: name, description, price label, duration | Service choices in the enquiry |
| Featured notice | Community notice |
| Enquiry routing and inbox | Receives every form, including the provisional build as structured data |

Hidden records and hidden collections stay hidden. The collection title decides the section, so keep one of the words above in it.

**Shopify opportunities, not connected:** read stock and price into "Bicycles"; link a listing to its product page; create a draft order from an accepted build. Each needs the owner's approval and access.

## Rebuild the assets

`CC0` is a folder of Poly Haven maps, `WORK` is any scratch folder. Blender 5.1 is needed.

```powershell
python source/textures.py CC0 ../../../../public/presence/crankhaus/tex
node source/export-bicycles.mjs WORK
blender -b -P source/bake.py -- WORK/fleet.glb ../../../../public/presence/crankhaus WORK 1600
python source/encode.py WORK ../../../../public/presence/crankhaus
blender -b -P source/demo-pictures.py -- WORK ../../../../public/presence/crankhaus/demo
```

`bake.py` also saves `crankhaus.blend` in the work folder. It is generated output, so it is not committed. Change `premises.py` instead.

## Checks

| Check | Command | Covers |
| --- | --- | --- |
| Content, builds, enquiry format, preview gate | `npx tsx --test lib/presence/crankhaus/*.test.ts` | 8 tests |
| Owner path | `python tests/owner-pilot.py` with the backend's environment | Real Flask routes, temporary database, mail off |
| Photo match | `node tests/views.mjs match URL OUT` | Ten solved photo cameras |
| Frame time | `node tests/views.mjs bench URL OUT performance,standard,high` | Fixed route at 1920 x 1080 |

## Measured performance

Production build, headed Chromium, 1920 x 1080, RTX 5070 **Laptop** GPU. Full data: `docs/benchmark.json`.

| Quality | Pixels drawn | GPU time per frame, workshop | Completed frames per second, lowest section | Load on localhost |
| --- | --- | --- | --- | --- |
| Light | 0.64 x | 0.5 ms | 110 | 7.3 s, first run |
| Standard | 1 x | 0.8 ms | 110 | 3.7 s |
| High | 2.56 x | 2.0 ms | 109 | 3.1 s |

The frame rate column is a floor: the test waits for each frame and reads it back, and that wait sets the limit. The slowest 1% of frames took up to 17.2 ms in that test. The 60 fps target is met on this card. Other graphics cards, real phones and slow networks have not been measured. The first visit transfers about 19 MB.

## Differences from the real place

| Area | Difference | Reason |
| --- | --- | --- |
| Scale | Set from an assumed 200 mm block course | No site measurement. See `docs/measurements.json` |
| Posters, framed photographs, products, bicycles | Original or generic stand-ins | No rights or stock confirmation |
| Crankhaus lettering | Redrawn approximation | Needs the owner's artwork and approval |
| People, vehicles, street art, neighbouring brands | Left out | Privacy and rights |
| Stockroom and WC | A closed door | Private |
| Upper floor | Obscured windows | Not photographed |
| Façade paint loss | Repeating pattern, denser and more even than the real wall | No photo-derived textures |
| Indoor light | Baked light is raised and neutralised to match how phone photos show the room | Artistic choice, not a light measurement |
| Steel drawers and glossy objects | Reflections are sharper and darker than in the photos | One shared reflection probe for the whole room |
| Workshop clutter, cables, fan, loose parts | Reduced | Detail budget |
| Raised display, left planter, lane building, rear parapets | Approximate | Little or no photo coverage |

The heritage register page for item I1016 refused automated access. Its content has not been read or used.

## Codex handoff

**One shared file changed.** `client/preview.js`: the `three-mesh-bvh/worker` import now carries `/* turbopackIgnore: true */`. Without it, any Next production build that imports `client/scene.js` stalls without an error. The realm's own esbuild output still bundles the worker, and its 21 tests pass.

Requests for the shared runtime, in order of value:

1. **Photos on public enquiries.** No public upload exists, so the service form cannot take photos. It needs size limits, scanning, retention and owner-only access.
2. **Room-owned exposure and tone mapping.** This room sets them on the renderer directly.
3. **Floor heights in `move`.** Eye height is fixed at 1.6 m, so this room adjusts it after movement to climb the display step.
4. **Touch walking.** `Place` has keyboard walking only. On phones this room relies on labels and the menu.
5. **Station labels from a room.** `onFrame` here could become a shared primitive.
6. **A typed entry point** for using a `Place` inside `presence-app`, so that each app page does not need its own type declarations.

Reusable as they are: `bicycle/` for any cycling client, `inspection.js` for any product on a stand, and `source/kit.py` with `bake.py` for other photographed premises.

## Owner demonstration, about ten minutes

1. Open `/p/crankhaus`. Ask which building this is before saying anything.
2. Choose **Walk in**. Let the owner look around without help.
3. Ask what is wrong in the room. Write it down.
4. Choose **Inspect this bicycle**. Turn it, then take it apart and put it back together.
5. Select the rear derailleur, then compare alternatives.
6. Choose **Change the build**. Try a frame that rules out a part, and read the reason.
7. Choose **Ask about this build** and send a demonstration enquiry. Nothing leaves the browser.
8. Show **Bicycles**, **Restorations** and **Community**. Say that all of it is sample content.
9. Show the table above: the owner edits these in the existing studio.
10. Choose **Give feedback**. The owner saves the answers as a file. Do not fill it in for them.

## Before going live

If the backend cannot be reached, the page falls back to labelled demo content and does not send enquiries. That suits a review. A public release should show an error instead.

## Needed from the owner before anything is public

Approval of the name, lettering and likeness of the premises. Site measurements. Photo, poster and artwork rights. Real services, stock and prices. Where enquiries go. Heritage wording, checked against the register.
