# Deploying SACC Website on cPanel

South Asia Computer Club (SACC) website — Next.js app for **https://sacc.southasiauni.ac.bd**.
The same code also runs on Vercel; this file is only about the cPanel (university) hosting.

> Never commit real values. This document lists environment variable **names** only;
> values live in cPanel → Setup Node.js App → Environment variables (or a `.env` file
> next to `app.js` on the server, which is never in git).

## How it fits together

- **App:** cPanel → **Setup Node.js App** (Passenger). Application startup file: **`app.js`**
  (the cPanel package generates `app.js`; in the repo the equivalent entry is `server.js`,
  used by `npm start`). Node.js **20.9+**.
- **Database:** MongoDB Atlas. In Atlas → Network Access, allow the cPanel server's
  outgoing IP (and Vercel's, while both run). Without the allowlist entry the site
  loads but every database page fails.
- **Uploads:** keep `UPLOAD_DIR` **outside the deploy/application folder** (for example a
  sibling `sacc-uploads/` folder) so replacing the app on update never deletes uploaded
  photos/videos. When the default image storage is Cloudinary or Google Drive
  (Dashboard → Settings → Image Storage), new images do not touch the server disk at all;
  cPanel storage uses `UPLOAD_DIR` and is served at `/uploads/…`.
- **Domain:** `sacc.southasiauni.ac.bd` pointed at the cPanel app. Set
  `NEXT_PUBLIC_SITE_URL=https://sacc.southasiauni.ac.bd` there.

## Environment variables (names only)

Required: `NEXT_PUBLIC_SITE_URL`, `MONGO_URI`, `JWT_SECRET` (long random string),
`JWT_EXPIRES_IN`.

Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_NOTIFICATION_EMAIL`
(Dashboard → Settings → Email overrides these once saved).

Image storage / Drive fallbacks: `CLOUDINARY_URL`, `CLOUDINARY_FOLDER`,
`GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`
(normally set in Dashboard → Settings instead).

Server: `PORT` (Passenger sets it), `UPLOAD_DIR`, `MAX_VIDEO_MB`, `TRUSTED_PROXY_HOPS`,
`ALLOW_REGISTRATION`, `CRON_SECRET`, `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`.

First/recovery accounts only (remove after use): `SEED_*`, `CREATE_ADMIN_*`
(see `scripts/seed.js` / `scripts/create-admin.js`; both refuse a remote/production
database without their explicit `*_ALLOW_REMOTE=true` opt-in).

## First install

1. Build the package (the cPanel server never builds):
   - GitHub → Actions → **cPanel package** (`.github/workflows/cpanel-package.yml`,
     runs on pushes to `main` and manually) → download the `usacc-cpanel-built` artifact, **or**
   - locally: `npm run build:cpanel-npm` → `usacc-cpanel-npm.tar.gz`.
2. cPanel → File Manager: upload and extract into the application folder.
   The package contains **no `.env`**.
3. Setup Node.js App: startup file `app.js`, add the environment variables above.
4. Click **Run NPM Install**, then **Restart**.
5. Open the site, sign in, and check Dashboard → Settings (contact details, email test,
   image storage default, Google Drive connection).
6. Atlas: confirm the server IP is allowlisted (step above) before debugging anything else.

## Updating

1. Push to GitHub `main` first; let the **cPanel package** workflow build the artifact
   (or build the tarball locally).
2. Optional SSH/rsync deploy instead of File Manager: rsync the extracted package to the
   application folder, **excluding** `UPLOAD_DIR`, `.env`, and `node_modules`
   (reinstall on the server), e.g. conceptually:
   `rsync -az --delete --exclude '.env' --exclude 'node_modules' --exclude '<uploads-folder>' ./ <user>@<host>:<app-folder>/`
   Keep the uploads folder outside the synced tree so `--delete` can never remove it.
3. Setup Node.js App → **Run NPM Install** (when dependencies changed) → **Restart**.
4. Verify: home page, `/news`, sign-in, and `https://sacc.southasiauni.ac.bd/api/health`.

## Background jobs & health check

Donation reminders run in-process while the app is up (`instrumentation.js`).
Optional cPanel cron health check:

```bash
curl -fsS -m 30 https://sacc.southasiauni.ac.bd/api/health > /dev/null 2>&1
```

On serverless hosting, call `GET /api/cron/donation-reminders` with
`Authorization: Bearer $CRON_SECRET` instead.

## Backups

- Database: MongoDB Atlas backups/snapshots.
- Uploads: back up the `UPLOAD_DIR` folder (outside the deploy dir) if cPanel storage is
  or was used; Cloudinary/Drive images live in those accounts.
- Settings that live in the database (contact details, image storage, Drive connection,
  permission matrix) come back with the database — keep the Atlas backup current.

## Troubleshooting

- **Site loads, data pages error:** Atlas IP allowlist, or wrong `MONGO_URI`.
- **"Build finished / Restart" message:** the `.next` build is missing or from another
  Next.js version — redeploy a fresh package, then Restart.
- **Images broken after update:** default storage is cPanel but `UPLOAD_DIR` changed or
  was inside the replaced folder — point it back at the preserved uploads folder.
- **Drive connect fails:** the OAuth client's authorized redirect URI must include
  `https://sacc.southasiauni.ac.bd/api/drive/callback` (Settings → Google Drive shows it).
- **Everyone signed out after an update:** expected once when session security changes
  (token version) — users simply sign in again.
