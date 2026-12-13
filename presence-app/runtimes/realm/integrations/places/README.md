# Hidden native destinations

From presence-app/runtimes/realm run `npm run build`, then use the pilot's Python environment to run `python -u -W ignore tests/launch-pilot.py --demo --connections`. Open the loopback URL printed by the launcher. This is a disposable local test. Omit `--connections` to leave the new lots out of the installation and disable their assets. The event-only mode is `--events`.

The ordinary installation registry stays unchanged. The rehearsal resolves additional unpublished draft envelopes with scripts/manifest.py. Its role-filtered directory, actors, stream, renderer, poses, movement, camera presets, object picking, fallback plan and input lifecycle belong to Presence. Per-visit controls are held in memory and do not go through the room stream. No household or driving history is fetched. Access to commissioned assets and consent to publish must be reviewed separately.

## Local sources

- GigOS artist-room geometry, lighting, environment and jacket modules come from gig-os-visual/app/listening-*.js. GIGOS_LISTENING defaults to C:/Dev/gig-os-visual/dist-listening/rooms/listening. The three house sleeves cue generated listening studies. They do not play the artists' masters.
- Pantry uses the supplied art/renders/final2/kitchen.blend and five destinations from frontend/src/room/routes.ts. The GLB is an actual room mesh with a view-independent daylight texture. Regenerate using Blender 5.1 in background mode with factory startup, auto-execution disabled, the source blend and --python integrations/places/export-kitchen.py. The exporter never saves the source scene.
- APEX_ROOT defaults to C:/Dev/apex-and-lean-upgrade with its existing installed packages. The supervised rehearsal bundles local circuit code with esbuild and injects the host Three.js namespace. Pinned asset hashes cover the allowed circuit, sky, surface and vehicle files. The host positions avatars in TeamBay local metres. Apex draws the circuit through the active Place renderer.

Use only trusted checkouts. Revalidate manifest changes with `python scripts/manifest.py export --worlds integrations/places/worlds --contracts integrations/places/contracts`, review the diff, and run tests/places-lots-proof.mjs with PLAYWRIGHT_MODULE and REALM_EVIDENCE set. Follow with the launch pilot using --connections --studio and repeat with --fallback.
