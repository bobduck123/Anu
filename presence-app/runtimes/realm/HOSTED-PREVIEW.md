# Protected visitor preview

The verified [World entry](https://presence-q08mu2r72-emadhatu-2110s-projects.vercel.app/world) uses application commit a0f93d4 plus a local asset export. A normal Git build omits these assets and retains the ordinary World page. Build production separately with the production environment.

## Repeat the export

Use Node 24 and the Python environment used by scripts/manifest.py. Install the app and realm lockfiles separately with npm ci. Prepare the pinned APEX_ROOT and GIGOS_LISTENING sources listed in integrations/places/README.md. Run the following from the repository root using a fresh staging directory outside the checkout. Stop on any failure.

```powershell
$sha = git rev-parse HEAD
$stage = "C:/Dev/artifacts/realm-$sha"
New-Item -ItemType Directory -Path $stage -ErrorAction Stop
git archive -o "$stage.tar" HEAD presence-app
tar -xf "$stage.tar" -C $stage
node presence-app/runtimes/realm/scripts/stage-preview.mjs "$stage/presence-app"
Set-Location $stage
npx vercel@latest link --yes --project presence --scope emadhatu-2110s-projects
npx vercel@latest project inspect presence
```

Verify the Vercel project root is presence-app and preview protection is enabled. Run `npx vercel@latest deploy --archive=tgz --meta sourceCommit=$sha` in the staging directory. The staged build writes public Supabase client configuration and creates a fresh channel prefix. No service key, user session or database writes are needed.

## Review

Open /world in two authorised browsers. Check the ballroom shows two visitors. Use Places to leave one visitor behind and enter Apex & Lean. Select Garage, Drive Silverstone and Back to garage. Check Kitchen in Pantry and Records in GigOS. Switch back to Doltone. A direct link can use /world?lot=apex-garage.

The room selector loads distinct scenes. Broadcast messages carry temporary random visitor IDs and poses within each scene. They are untrusted and convey no permissions. Anyone with the channel name and public client configuration can join that channel. Keep private data out. Voice, bookings, authoring, saved changes and the local event studio are excluded. To roll back, use the previous preview URL and retire the staged deployment in Vercel.

## Approved production test on 14 December 2026

The owner approved public access and confirmed clearance for these four destinations on the existing Presence test site. Use the same clean staging export and run `npx vercel@latest deploy --prod --archive=tgz --build-env PRESENCE_REALM_RELEASE=four-places` from the linked staging root. The flag applies only to this deployment. Check https://your-presence.vercel.app/world in a signed-out browser and verify all four places. A plain Git build lacks the staged assets. The previous production deployment for rollback is dpl_12Y5H9cgmds2naqwZwrfnxddVMma. No subscription change.
