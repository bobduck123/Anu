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
