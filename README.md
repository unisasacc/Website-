# South Asia Computer Club (SACC) — Website

Official website of the South Asia Computer Club, Department of CSE, University of South Asia.

**Live site:** https://sacc.southasiauni.ac.bd

Next.js 16 (App Router) · React 19 · JavaScript (no TypeScript) · Tailwind CSS · MongoDB / Mongoose · Cloudinary (photos)

> Detailed "where do I edit…" guide for every feature: [PROJECT_MAP.md](PROJECT_MAP.md)

## Getting started (local)

```bash
npm install
cp .env.example .env   # then fill in the values (see "Environment variables" below)
npm run dev            # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` / `npm start` | Production build and server (`server.js`) |
| `npm run build:cpanel-npm` | Builds the cPanel package `usacc-cpanel-npm.tar.gz` (see Deployment) |
| `npm run lint` | ESLint |

## Features

**Public site:** Home, About, Executives, Alumni directory, News & Events, Gallery, Contact, Join (membership
application + payment), Register / Login, member Account (profile, password, club members, payments, certificates),
certificate verification (`/certificates/<code>`), legal pages.

**Admin dashboard (`/dashboard`):**

| Section | Path |
| --- | --- |
| News & Events (posts, photos, videos) | `/dashboard/news` |
| Executives & committees | `/dashboard/executives` |
| Alumni | `/dashboard/alumni` |
| Gallery | `/dashboard/gallery` |
| About page | `/dashboard/about` |
| **Project Showcase** (home page project cards: add / edit / reorder / hide) | `/dashboard/projects` |
| Executive & event certificates (PDF with QR) | `/dashboard/certificates`, `/dashboard/event-certificates` |
| Membership applications, club members, payments, payment methods | `/dashboard/membership`, `/dashboard/members`, `/dashboard/payments`, `/dashboard/payment-methods` |
| Users, activity log, login history, traffic, contact messages | `/dashboard/users`, `/dashboard/activity`, `/dashboard/login-history`, `/dashboard/traffic`, `/dashboard/contact-messages` |
| Settings (contact details, email, image storage, Google Drive, timezone, registration) | `/dashboard/settings` |
| Roles & Permissions (faculty/student/alumni matrix) | `/dashboard/roles` |

## Image uploads (Cloudinary / Google Drive / cPanel)

One default destination for every image upload, chosen in Dashboard → Settings → **Image Storage**:
**Cloudinary** (the club's own account, entered there; `CLOUDINARY_URL` is only a fallback),
**Google Drive** (the club account, `drive.file` scope — only files the site creates), or
**cPanel** (`UPLOAD_DIR` on the server, served at `/uploads/…`; unavailable on Vercel).
Photos are resized to WebP before storing. The same panel can scan/migrate old images to the
saved Cloudinary account (idempotent, nothing deleted from old locations).
Logic: [src/server/services/image-storage.service.js](src/server/services/image-storage.service.js).

## Student IDs

Student IDs use the university format **`241-0043-006`** (10 digits, 3-4-3). Any 10-digit ID is saved in this
format whether it is typed with dashes, spaces or none, older IDs saved without dashes are shown with them, and
search boxes find an ID with or without dashes. Helpers: [src/lib/student-id.js](src/lib/student-id.js).

## Environment variables

Copy [.env.example](.env.example) to `.env`. Never commit `.env` (it is in `.gitignore`).

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | yes | `https://sacc.southasiauni.ac.bd` — canonical links, sitemap, emails, CORS |
| `MONGO_URI` | yes | MongoDB connection string (database name in the URI) |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | yes | Login sessions |
| `CLOUDINARY_URL` | recommended | `cloudinary://<api_key>:<api_secret>@<cloud_name>` — photo storage |
| `CLOUDINARY_FOLDER` | no | Root folder in Cloudinary (default `usacc`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | for email | Club mailbox, e.g. host `southasiauni.ac.bd`, port `587` (or `465` SSL), user `computerclub@southasiauni.ac.bd` |
| `CONTACT_NOTIFICATION_EMAIL` | no | Inbox for admin notifications |
| `ALLOW_REGISTRATION` | no | `false` turns off self sign-up at `/register` |
| `UPLOAD_DIR`, `MAX_VIDEO_MB` | no | Server folder for videos / photos when Cloudinary is off; max video size |
| `GOOGLE_DRIVE_*` | no | Fallback for the Google Drive connection set up in Dashboard → Settings |
| `CRON_SECRET` | no | Protects `/api/cron/donation-reminders` on serverless hosts |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | no | Search engine verification codes |

**Email:** settings saved in Dashboard → Settings → Email take priority over the `SMTP_*` variables. After changing
the mailbox, update it there too and use "Send test email".

## Roles, accounts & permissions

Roles: **admin** (full access), **faculty** (dashboard limited by Dashboard → Roles & Permissions matrix),
**student**, **alumni**. Sign-up includes email verification; password reset is by emailed single-use link
(`/forgot-password`). Dashboard buttons hide/disable actions the role cannot do; the API enforces the same
permissions server-side.

## Deployment (cPanel)

Full guide: [DEPLOY_CPANEL.md](DEPLOY_CPANEL.md) (env var names, Atlas allowlist, uploads outside the deploy folder).

1. Make sure `.env` has `NEXT_PUBLIC_SITE_URL=https://sacc.southasiauni.ac.bd`, then build the package on your
   computer:
   ```bash
   npm run build:cpanel-npm
   ```
   This creates `cpanel-npm-build/` and `usacc-cpanel-npm.tar.gz` (the server never builds).
2. Upload and extract the archive in the app folder on cPanel.
3. In **Setup Node.js App**: startup file `app.js`, then add the environment variables (`MONGO_URI`, `JWT_SECRET`,
   `NEXT_PUBLIC_SITE_URL`, `CLOUDINARY_URL`, `SMTP_*`, …). The package contains **no `.env`** — the variables must be
   set here (or in a `.env` placed next to `app.js`).
4. Click **Run NPM Install**, then **Restart**.

Optional health check (cPanel cron job):

```bash
curl -fsS -m 30 https://sacc.southasiauni.ac.bd/api/health > /dev/null 2>&1
```

## Project structure

```
app/                  routes — public pages, /dashboard, /api (thin route files)
src/
  views/              page views (dashboard editors, login, account)
  components/         ui/, forms/ (EntityForm, ImageField, ListEditor…), home/, layout/, dashboard/
  server/
    controllers/      HTTP handlers
    services/         business logic (settings, upload, cloudinary, membership, payments…)
  models/             Mongoose schemas
  lib/                helpers (db, session, student-id, image-encode…)
  config/             site.js, navigation.js (menus + dashboard sidebar)
  data/               static content (home page text, legal pages, seed data)
scripts/              build.js, build-cpanel.js, pack-cpanel.js
server.js             production server (npm start)
proxy.js              protects /dashboard, CORS for /api
```
