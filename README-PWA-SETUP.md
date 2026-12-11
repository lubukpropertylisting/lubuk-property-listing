# Lubuk Property Listing — PWA package

Files in this package:
- `index.html` — updated site HTML with PWA metadata and service-worker registration.
- `manifest.webmanifest` — install metadata.
- `service-worker.js` — app-shell caching only. It deliberately bypasses Supabase/auth/API traffic and does not cache private records.
- `icons/` — app icons.

## GitHub upload (branch `website-upgrade-pwa`)
Upload/replace `index.html` at the repository root, then add `manifest.webmanifest`, `service-worker.js`, and the three PNG files under `icons/`. Keep existing Supabase environment variables and backend configuration unchanged.

## Important
This package is a PWA integration draft and must be tested in the Vercel Preview deployment before merging to `main`. PWA installation requires HTTPS and a valid manifest/service worker. The service worker caches only the app shell; application data should continue to load securely from Supabase. Offline access to private data is intentionally not provided. Confirm that all app assets and routes work from the root deployment path.
