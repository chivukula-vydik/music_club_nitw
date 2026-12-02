# Music Club NITW

[![CI](https://github.com/chivukula-vydik/music_club_nitw/actions/workflows/ci.yml/badge.svg)](https://github.com/chivukula-vydik/music_club_nitw/actions/workflows/ci.yml)
[![reminders](https://github.com/chivukula-vydik/music_club_nitw/actions/workflows/reminders.yml/badge.svg)](https://github.com/chivukula-vydik/music_club_nitw/actions/workflows/reminders.yml)

Website and member portal for the Music Club at NIT Warangal.
Live at **https://music-club-nitw.vercel.app**

- **Public site**: home, gallery, announcements.
- **Member portal** (`/portal`): sign in with an `@student.nitw.ac.in` account, book jam-room slots, see the club roster, post minutes of meetings, create events with auto-generated Google Meet links.
- **Notifications**: branded emails and phone push for new events, 1-day and 15-minute event reminders, jam-slot reminders 1 hour ahead, a daily "today's slots" digest, and direct messages from slot managers.
- **Installable** as a PWA, with a service worker for offline assets and push.

## Tech stack

| Layer | What |
|---|---|
| Frontend | Static HTML pages with React, rendered by a small bundled runtime (`support.js`). No build step. |
| Backend | Vercel serverless functions in `api/` (Node.js, CommonJS) |
| Database + auth | Supabase (Postgres with row-level security, Google OAuth, email OTP) |
| Email | Nodemailer over Gmail SMTP |
| Push | Web Push (VAPID) via `web-push` |
| Calendar | Google Calendar API (Meet links) |
| Scheduling | Vercel cron (daily digest) + GitHub Actions cron every 15 min (reminders) |

See **[ARCHITECTURE.md](ARCHITECTURE.md)** for diagrams and the request flows.

## Project structure

```
├── Music Club NITW.dc.html   home page (served at /)
├── Member Portal.dc.html     member portal (served at /portal)
├── Gallery.dc.html           gallery
├── Announcements.dc.html     announcements
├── db.js                     portal data layer: Supabase or local demo mode, same API
├── supabase-config.js        public Supabase URL + anon key
├── sw.js                     service worker: asset cache, push notifications
├── manifest.json             PWA manifest
├── support.js                generated React page runtime (do not edit)
├── image-slot.js             <image-slot> web component
├── rainGlass.js, RainGlass.jsx   WebGL rain-on-glass effect
├── oblivion/                 assets + scripts for the Oblivion event theme
├── api/                      serverless functions (see below)
├── supabase-*.sql            schema migrations, run in order in the Supabase SQL editor
├── supabase-setup.md         one-time backend setup guide
├── test/                     automated tests (node:test)
└── .github/workflows/        CI + reminder cron
```

### API endpoints

| Endpoint | Method | Auth | Purpose |
|---|---|---|---|
| `/api/send-otp` | POST | institute email | Email a one-time sign-in code |
| `/api/verify-otp` | POST | signed token | Verify a code (HMAC-signed, 10-min expiry) |
| `/api/create-event` | POST | member JWT | Create a Google Calendar event with a Meet link |
| `/api/notify-new-event` | POST | member JWT | Email + push everyone invited to a new event (roster addresses only) |
| `/api/slot-message` | POST | that day's manager | Message the people booked on a jam slot |
| `/api/notify-events` | GET | – | Send due reminders, purge minutes > 4 months old. Pinged every 15 min. |
| `/api/todays-slots` | GET | `CRON_SECRET` | Morning digest to every member (Vercel cron, 07:00 IST) |

`api/_push.js` is a shared helper (the underscore stops Vercel exposing it).

## Running locally

```bash
npm install
cp .env.example .env      # fill in the values
npx vercel dev            # serves the pages and api/ on http://localhost:3000
```

Without Supabase values in `supabase-config.js`, the portal runs in **local demo mode**: data lives in your browser only, so you can work on the UI with no backend.

### Environment variables

Set these in Vercel → Project → Settings → Environment Variables (and `.env` for local dev):

| Variable | Used by |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | all API functions (server-side only, never put the service key in the site) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | all email |
| `OTP_SECRET` | signing OTP tokens |
| `ALLOWED_ORIGIN` | CORS |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | Meet link generation |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | phone push (optional, emails still go without it) |
| `CRON_SECRET` | protects `/api/todays-slots` |

Full backend setup, including the Google OAuth and refresh-token steps, is in **[supabase-setup.md](supabase-setup.md)**.

## Testing

```bash
npm test
```

Uses Node's built-in test runner, so there's nothing extra to install. Tests never touch the network, Supabase, or SMTP.

| File | Covers |
|---|---|
| `test/api.test.js` | OTP sign/verify round-trip and tampering (wrong code, wrong email, expired, forged expiry, malformed tokens); institute-email gating; auth checks on every protected endpoint; cron secret enforcement; date validation and hour rollover; jam-slot time mapping; HTML escaping in emails; push being a safe no-op without keys |
| `test/notify.test.js` | Email endpoints run end-to-end against fake Supabase and SMTP: forged, missing and non-member tokens are refused; HTML in event titles and descriptions is escaped; outside addresses can't be mailed; the event lead can't be spoofed |
| `test/site.test.js` | `vercel.json` routes and crons point at real files; manifest and service-worker precache entries exist; every local `src`/`href` in every page resolves (catches broken asset links before deploy) |

## CI/CD

| Workflow | Trigger | Does |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | push to `master`, every PR | `npm ci` + `npm test` on Node 22 and 24 |
| [`reminders.yml`](.github/workflows/reminders.yml) | every 15 min | pings `/api/notify-events` (Vercel Hobby crons only run daily) |

Deployment is Vercel's Git integration: pushes to `master` go to production, other branches get preview URLs.

## Contributing

1. Branch off `master`.
2. Make the change. If it adds a function in `api/`, add a test in `test/api.test.js`.
3. `npm test`, then open a PR. CI must pass before merge.
4. Schema changes go in a new `supabase-<name>.sql` file. Keep row-level security on for every table.
