# Local Presence event studio

From presence-app/runtimes/realm with Node 24, the locked dependencies and the pinned backend Python environment on PATH, run the following commands.

```powershell
npm.cmd run build
python -u -W ignore tests/launch-pilot.py --demo --events
```

Open the printed loopback address for the shared multiplayer venue or append `/ballroom/` for the event experience. One server owns both pages. Use only fictional details. The pilot ends after an hour. No other service, event database or separate browser login is required. The public walkthrough, editor, optional standalone seating desk and non-demo launcher keep their own entry points.

**What travels with you.** The Experience, Design, Reserve and Operate controls use the same event document. On initial entry, the wedding preset takes matching public furniture positions from Presence. A saved design or a read-only share takes precedence. Use Save, then Shared room and Resume event to revisit a saved version in this tab. The tab remembers only a design ID. The event service checks access. Shared room renders the multiplayer layout with its own lighting, seating and movement. Private event changes, guests, photos, requests and prices never become shared world edits through this port. Switching to the studio leaves the multiplayer stream.

**Boundaries.** The integration composes the existing 63 pinned inputs from C:/Dev/gig-os-doltone/venues/doltone-hyde-park at startup. Set DOLTONE_PILOT for another matching copy. Changed files require review against integrations/gigos/studio-source.json. The standalone build, data and evidence folders are never mounted. The input server provides its unchanged synthetic role, availability, quote, hold, proposal, moderation and booking simulation. No real payment, email or booking occurs. The separate Request a walkthrough form calls the same Presence route as the original shared room. The demo has a disposable event database and a disposable Flask store. Its role picker is a demonstration tool with no production security claim.

**Verification.** With PLAYWRIGHT_MODULE and REALM_EVIDENCE set as in the rehearsal guide, run tests/launch-pilot.py with --events --studio and separately with --events --fallback. The first exercises the native event workflow and the existing Studio inbox fixture. The second changes the no-WebGL plan and submits a synthetic request. The original demo dependencies are read-only. Keep all event data synthetic. Stop the process to close the disposable store.

## Hidden connections rehearsal

The default launcher has no event mount. The event rehearsal above has no connections catalogue. For the opt-in, separate preview run the following instead, from the same folder.

```powershell
python -u -W ignore tests/launch-pilot.py --demo --events --connections
```

Use the printed localhost address for this preview and keep the IPv6 address for the regular rehearsal so their demo cookies remain separate. These sessions have independent in-memory stores. Append `/ballroom/` to open the event experience, then use **Places**. In the 3D venue use **Places → Explore Presence rooms**. A missing portal target opens the directory in this preview. A real, accessible lot takes precedence. The public network and the main Presence application's World route remain closed.

- The local operator must enable the preview at startup. Query strings cannot enable the assets. The directory is hidden in normal use. This flag is a development choice and provides no authentication.
- The six synthetic profiles in the reviewed rooms namespace use their existing Presence DNA, theme, graph and blueprint components. Custom/private pilots, external media and real contact destinations are excluded. Access to a room neither identifies a visitor nor grants an editing role.
- The directory reads public lots from the current session's world list. It draws a diagram of the shared venue from its public geometry. Opening an individual room leaves the original scene mounted. **Doltone** returns to it. Selecting a different lot uses the same world access path. No room becomes a shared 3D lot by being listed here.
- Only Doltone is installed. The Signal Room ID has no installed scene. The separate transport fixture tests actual lot travel by menu and by portal without installing a new world. No Stage 3 admission or publication.
- Run `node tests/places-lots-proof.mjs` with REALM_EVIDENCE and PLAYWRIGHT_MODULE set. The closed-mode asset checks and two-lot round trip use synthetic control data. Add --connections to the two browser runs above to verify the six destinations, reduced-motion path, gallery, return to unsaved work and staff proposal.
